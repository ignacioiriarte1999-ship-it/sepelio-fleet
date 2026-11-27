import { describe, expect, it } from "vitest";
import { crearCola, DIAS_RETENCION, memoriaAlmacen, type ResultadoEnvio } from "./cola";

const DIA = 86_400_000;
const datos = (km: string) => ({ vehiculo_id: "v1", km, litros: "40", importe_total: "40000" });

function nueva(t0 = 1_000_000) {
  let t = t0;
  const almacen = memoriaAlmacen();
  const cola = crearCola(almacen, () => (t += 1000));
  return { almacen, cola, avanzar: (ms: number) => { t += ms; } };
}
const ok = async (): Promise<ResultadoEnvio> => ({ tipo: "ok" });

describe("cola de cargas sin conexión", () => {
  it("encolar es idempotente: la misma clave no se duplica", async () => {
    const { cola } = nueva();
    const a = await cola.encolar("u1", "id-1", datos("100"));
    const b = await cola.encolar("u1", "id-1", datos("999"));
    expect(b).toEqual(a);
    expect((await cola.delUsuario("u1")).length).toBe(1);
    expect((await cola.delUsuario("u1"))[0]?.datos.km).toBe("100");
  });

  it("envía en el orden en que se crearon (el km debe ser creciente) y vacía la cola", async () => {
    const { cola } = nueva();
    await cola.encolar("u1", "c", datos("300"));
    await cola.encolar("u1", "a", datos("100"));
    await cola.encolar("u1", "b", datos("200"));
    const orden: string[] = [];
    const r = await cola.sincronizar("u1", async (i) => { orden.push(i.id); return { tipo: "ok" }; });
    expect(orden).toEqual(["c", "a", "b"]);                       // orden de creación, no alfabético ni por km
    expect(r).toEqual({ enviadas: 3, rechazadas: 0, pendientes: 0, cortado: false });
  });

  it("ante un problema de red corta y conserva todo lo restante, sin saltear ninguna", async () => {
    const { cola } = nueva();
    for (const id of ["1", "2", "3"]) await cola.encolar("u1", id, datos(id));
    let n = 0;
    const r = await cola.sincronizar("u1", async () => (++n === 2 ? { tipo: "reintentar" } : { tipo: "ok" }));
    expect(r).toEqual({ enviadas: 1, rechazadas: 0, pendientes: 2, cortado: true });
    expect((await cola.delUsuario("u1")).map((i) => i.id)).toEqual(["2", "3"]);
    const r2 = await cola.sincronizar("u1", ok);                   // al volver la señal se completa
    expect(r2).toEqual({ enviadas: 2, rechazadas: 0, pendientes: 0, cortado: false });
  });

  it("una carga rechazada no se reintenta sola, queda a la vista con su motivo y no frena a las demás", async () => {
    const { cola } = nueva();
    for (const id of ["1", "2", "3"]) await cola.encolar("u1", id, datos(id));
    const r = await cola.sincronizar("u1", async (i) => (i.id === "2" ? { tipo: "rechazo", error: "Kilometraje inconsistente" } : { tipo: "ok" }));
    expect(r).toEqual({ enviadas: 2, rechazadas: 1, pendientes: 0, cortado: false });
    const resto = await cola.delUsuario("u1");
    expect(resto).toHaveLength(1);
    expect(resto[0]).toMatchObject({ id: "2", estado: "rechazada", error: "Kilometraje inconsistente" });
    let llamadas = 0;
    await cola.sincronizar("u1", async () => { llamadas++; return { tipo: "ok" }; });
    expect(llamadas).toBe(0);                                      // la rechazada no se reenvía
  });

  it("reintentar() vuelve a poner una rechazada como pendiente, con datos corregidos", async () => {
    const { cola } = nueva();
    await cola.encolar("u1", "1", datos("50"));
    await cola.sincronizar("u1", async () => ({ tipo: "rechazo", error: "km bajo" }));
    expect(await cola.reintentar("u1", "1", datos("500"))).toBe(true);
    const enviados: string[] = [];
    await cola.sincronizar("u1", async (i) => { enviados.push(i.datos.km ?? ""); return { tipo: "ok" }; });
    expect(enviados).toEqual(["500"]);
    expect(await cola.reintentar("u1", "no-existe")).toBe(false);
  });

  it("solo envía lo del usuario con sesión; lo de otros se conserva intacto", async () => {
    const { cola } = nueva();
    await cola.encolar("u1", "a", datos("1"));
    await cola.encolar("u2", "b", datos("2"));
    const vistos: string[] = [];
    await cola.sincronizar("u2", async (i) => { vistos.push(i.id); return { tipo: "ok" }; });
    expect(vistos).toEqual(["b"]);
    expect((await cola.delUsuario("u1")).map((i) => i.id)).toEqual(["a"]);
    expect(await cola.descartar("u2", "a")).toBe(false);          // no puede descartar lo ajeno
    expect(await cola.reintentar("u2", "a")).toBe(false);
  });

  it("descartar quita solo lo propio", async () => {
    const { cola } = nueva();
    await cola.encolar("u1", "a", datos("1"));
    expect(await cola.descartar("u1", "a")).toBe(true);
    expect(await cola.delUsuario("u1")).toEqual([]);
  });

  it(`purga lo anterior a ${DIAS_RETENCION} días, de cualquier usuario`, async () => {
    const { cola, avanzar } = nueva();
    await cola.encolar("u1", "viejo", datos("1"));
    await cola.encolar("u2", "viejo2", datos("2"));
    avanzar((DIAS_RETENCION + 1) * DIA);
    await cola.encolar("u1", "nuevo", datos("3"));
    expect(await cola.purgarVencidos()).toBe(2);
    expect((await cola.delUsuario("u1")).map((i) => i.id)).toEqual(["nuevo"]);
    expect(await cola.delUsuario("u2")).toEqual([]);
  });

  it("no comparte referencias con lo guardado (modificar el original no altera la cola)", async () => {
    const { cola } = nueva();
    const d = datos("10");
    await cola.encolar("u1", "a", d);
    d.km = "9999";
    expect((await cola.delUsuario("u1"))[0]?.datos.km).toBe("10");
  });
});
