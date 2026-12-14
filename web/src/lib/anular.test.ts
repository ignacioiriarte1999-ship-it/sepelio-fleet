import { describe, expect, it, vi } from "vitest";

/** `redirect` corta la ejecución en Next; acá se simula lanzando, para que el flujo sea el mismo. */
class Salida extends Error {
  constructor(readonly destino: string) { super(destino); }
}
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Salida(u); } }));
const revalidados: string[] = [];
vi.mock("next/cache", () => ({ revalidatePath: (r: string) => { revalidados.push(r); } }));
const rolesExigidos: string[][] = [];
vi.mock("@/lib/sesion", () => ({ exigirRol: async (...r: string[]) => { rolesExigidos.push(r); return { rol: "admin" }; } }));

let bd: ReturnType<typeof fingirBase>;
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => bd.cliente }));

/** Base simulada: anota la consulta que se armó y devuelve lo que se le indique. */
function fingirBase(resultado: { data: unknown[] | null; error: { code?: string; message: string } | null }) {
  const consulta = { tabla: "", cambios: {} as Record<string, unknown>, filtros: [] as [string, string][], seleccion: "" };
  const q = {
    eq(col: string, val: string) { consulta.filtros.push([col, val]); return q; },
    select(cols: string) { consulta.seleccion = cols; return Promise.resolve(resultado); },
  };
  const cliente = {
    from(tabla: string) {
      consulta.tabla = tabla;
      return { update(cambios: Record<string, unknown>) { consulta.cambios = cambios; return q; } };
    },
  };
  return { cliente: cliente as never, consulta };
}

const { anularRegistro } = await import("./anular");

const base = { tabla: "vehiculos" as const, id: "v1", roles: ["admin" as const, "operador" as const], ruta: "/vehiculos/v1", ok: "Vehículo anulado" };
const form = (motivo?: string) => { const f = new FormData(); if (motivo !== undefined) f.set("motivo", motivo); return f; };
/** Corre la anulación y devuelve a dónde terminó redirigiendo. */
async function correr(opts: Parameters<typeof anularRegistro>[0]): Promise<string> {
  try { await anularRegistro(opts); } catch (e) { if (e instanceof Salida) return e.destino; throw e; }
  throw new Error("anularRegistro tendría que haber redirigido siempre");
}

describe("anularRegistro", () => {
  it("guarda el motivo en la fila pedida y lleva al destino con el mensaje", async () => {
    bd = fingirBase({ data: [{ id: "v1" }], error: null });
    revalidados.length = 0; rolesExigidos.length = 0;
    const destino = await correr({ ...base, formData: form("Alta duplicada"), destino: "/vehiculos" });
    expect(bd.consulta).toEqual({ tabla: "vehiculos", cambios: { motivo_anulacion: "Alta duplicada" }, filtros: [["id", "v1"]], seleccion: "id" });
    expect(destino).toBe("/vehiculos?ok=Veh%C3%ADculo%20anulado");
    expect(revalidados).toEqual(["/vehiculos"]);
    expect(rolesExigidos).toEqual([["admin", "operador"]]);
  });

  it("sin destino propio vuelve a la misma pantalla", async () => {
    bd = fingirBase({ data: [{ id: "v1" }], error: null });
    expect(await correr({ ...base, formData: form("Carga equivocada") })).toBe("/vehiculos/v1?ok=Veh%C3%ADculo%20anulado");
  });

  it("agrega las condiciones extra a la consulta (p. ej. solo lecturas manuales)", async () => {
    bd = fingirBase({ data: [{ id: "l1" }], error: null });
    await correr({ ...base, tabla: "lecturas_odometro" as const, id: "l1", formData: form("Km mal tipeado"), condiciones: { origen: "manual" } });
    expect(bd.consulta.filtros).toEqual([["id", "l1"], ["origen", "manual"]]);
  });

  it("no toca la base si el motivo es corto o falta", async () => {
    for (const m of ["ab", "   ", undefined]) {
      bd = fingirBase({ data: [{ id: "v1" }], error: null });
      const destino = await correr({ ...base, formData: form(m) });
      expect(destino).toBe("/vehiculos/v1?error=Indic%C3%A1%20un%20motivo%20(m%C3%ADnimo%205%20caracteres)");
      expect(bd.consulta.tabla).toBe("");
    }
  });

  it("cero filas (sin permiso, inexistente o ya anulado) se avisa, no se da por bueno", async () => {
    bd = fingirBase({ data: [], error: null });
    expect(await correr({ ...base, formData: form("Alta duplicada") })).toBe("/vehiculos/v1?error=No%20se%20pudo%20anular.");
    bd = fingirBase({ data: [], error: null });
    expect(await correr({ ...base, formData: form("Alta duplicada"), sinEfecto: "Solo se anulan lecturas manuales." }))
      .toBe("/vehiculos/v1?error=Solo%20se%20anulan%20lecturas%20manuales.");
  });

  it("traduce el error de la base en vez de mostrar el texto técnico", async () => {
    bd = fingirBase({ data: null, error: { code: "42501", message: "new row violates row-level security policy" } });
    expect(await correr({ ...base, formData: form("Alta duplicada") })).toBe("/vehiculos/v1?error=No%20ten%C3%A9s%20permiso%20para%20esta%20operaci%C3%B3n.");
  });

  it("un error de la base no refresca ninguna pantalla", async () => {
    bd = fingirBase({ data: null, error: { code: "23503", message: "foreign key" } });
    revalidados.length = 0;
    await correr({ ...base, formData: form("Alta duplicada") });
    expect(revalidados).toEqual([]);
  });
});
