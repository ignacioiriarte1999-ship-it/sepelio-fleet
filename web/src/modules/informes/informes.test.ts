import { describe, expect, it, vi } from "vitest";
import { enlaceOrigen } from "./enlaces";
import { aCsv, columnasDetalle, COLUMNAS_FLOTA, respuestaCsv } from "./csv";

describe("enlaceOrigen", () => {
  it("lleva al registro que originó el importe", () => {
    expect(enlaceOrigen("mantenimiento", "abc")).toBe("/mantenimiento/abc");
    expect(enlaceOrigen("gasto_directo", "g1")).toBe("/gastos/g1");
    expect(enlaceOrigen("gasto_general", "g2")).toBe("/gastos/g2");
    expect(enlaceOrigen("combustible", "c1")).toBe("/combustible");
  });
});

describe("CSV del informe", () => {
  it("la cabecera tiene todas las columnas y los textos peligrosos se neutralizan", () => {
    const csv = aCsv(columnasDetalle({ v1: "AAA111" }), [{ fecha: "2025-03-05", vehiculo_id: "v1", tipo: "gasto_directo", categoria: "Peaje", descripcion: "=HYPERLINK(\"http://x\")", importe: 500, origen_id: "o1", enlace_id: "o1" }]);
    const [cab, fila] = csv.split("\r\n");
    expect(cab).toBe("Fecha;Patente;Tipo;Concepto;Descripción;Importe ($);Id de origen");
    expect(fila).toContain("'=HYPERLINK");
    expect(COLUMNAS_FLOTA).toHaveLength(14);
  });
  it("la respuesta es descargable, con BOM UTF-8, sin caché y con tipo fijo", async () => {
    const r = respuestaCsv("flota_2025-03_2025-04.csv", "Patente\r\n");
    expect(r.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="flota_2025-03_2025-04.csv"');
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    const bytes = new Uint8Array(await r.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);          // BOM UTF-8 (text() lo descartaría al decodificar)
  });
});

// ---- Rutas de exportación: autorización y validación ----
vi.mock("server-only", () => ({}));
const sesion = vi.fn();
const informe = vi.fn();
vi.mock("@/lib/sesion", () => ({ obtenerSesion: () => sesion() }));
vi.mock("./queries", async (orig) => ({ ...(await orig<typeof import("./queries")>()), informeFlota: (...a: unknown[]) => informe(...a), detalleCostos: vi.fn().mockResolvedValue([]), patentesPorId: vi.fn().mockResolvedValue({}) }));
const flota = await import("@/app/api/informes/flota/route");
const detalle = await import("@/app/api/informes/detalle/route");
const req = (ruta: string, q: string) => new Request(`https://x.test/api/informes/${ruta}?${q}`);
const conRol = (rol: string, activo = true) => sesion.mockResolvedValue({ perfil: { rol, activo } });

describe("rutas CSV", () => {
  it("rechaza (403) a quien no es admin o gerente, o no está activo, o no tiene sesión", async () => {
    for (const rol of ["operador", "consulta", "chofer"]) { conRol(rol); expect((await flota.GET(req("flota", "desde=2025-03&hasta=2025-04"))).status).toBe(403); expect((await detalle.GET(req("detalle", "desde=2025-03&hasta=2025-04"))).status).toBe(403); }
    conRol("admin", false); expect((await flota.GET(req("flota", "desde=2025-03&hasta=2025-04"))).status).toBe(403);
    sesion.mockResolvedValue(null); expect((await flota.GET(req("flota", "desde=2025-03&hasta=2025-04"))).status).toBe(403);
    expect(informe).not.toHaveBeenCalled();
  });
  it("valida el período (400) antes de consultar", async () => {
    conRol("gerente");
    for (const q of ["", "desde=2025-03", "desde=2025-04&hasta=2025-03", "desde=2020-01&hasta=2025-01", "desde=x&hasta=y"]) expect((await flota.GET(req("flota", q))).status).toBe(400);
    expect(informe).not.toHaveBeenCalled();
  });
  it("entrega el CSV al gerente con el nombre del período", async () => {
    conRol("gerente");
    informe.mockResolvedValue({ filas: [{ vehiculo_id: "v", patente: "AAA111", km_recorridos: 600, km_medidos: 500, litros_medidos: 50, km_por_litro: 10, costo_combustible: 94000, costo_mantenimiento: 1500, costo_gasto_directo: 500, costo_gasto_general: 500, costo_total: 96500, costo_por_km: 160.83, dias_vigente: 61, dias_en_taller: 4, disponibilidad_pct: 93.4, ordenes_cerradas: 1, dias_inmovilizacion_prom: 3 }], error: null });
    const r = await flota.GET(req("flota", "desde=2025-03&hasta=2025-04"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toContain("flota_2025-03_2025-04.csv");
    const texto = await r.text();
    expect(texto).toContain("AAA111;600;94000;1500;500;500;96500;160,83;10;61;4;93,4;1;3");
  });
  it("si la consulta falla responde 500 sin filtrar el detalle del error", async () => {
    conRol("admin");
    informe.mockResolvedValue({ filas: [], error: "relation secreta no existe" });
    const r = await flota.GET(req("flota", "desde=2025-03&hasta=2025-04"));
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain("secreta");
  });
});
