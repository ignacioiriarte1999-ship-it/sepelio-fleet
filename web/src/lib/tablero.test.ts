import { describe, expect, it } from "vitest";
import type { ResumenOperativo } from "@/modules/informes/queries";
import { construirAgenda, forma, plural, segmentosFlota } from "./tablero";

const cero: ResumenOperativo = { vehiculos_activos: 0, vehiculos_en_taller: 0, vehiculos_fuera_servicio: 0, ordenes_abiertas: 0, docs_vencidos: 0, docs_por_vencer: 0,
  licencias_vencidas: 0, licencias_por_vencer: 0, novedades_abiertas: 0, novedades_criticas: 0, gastos_pendientes: 0, lecturas_a_revisar: 0, cargas_a_revisar: 0, servicios_hoy: 0, servicios_proximos: 0 };

describe("plural y forma", () => {
  it("concuerdan en número", () => {
    expect(plural(1, "documento", "documentos")).toBe("1 documento");
    expect(plural(3, "documento", "documentos")).toBe("3 documentos");
    expect(plural(1200, "km", "km")).toBe("1.200 km");
    expect(forma(1, "gasto espera", "gastos esperan")).toBe("gasto espera");
    expect(forma(0, "gasto espera", "gastos esperan")).toBe("gastos esperan");
  });
});

describe("construirAgenda", () => {
  it("sin pendientes no hay items (la pantalla muestra «todo en orden»)", () => expect(construirAgenda(cero, "admin")).toEqual([]));

  it("ordena de lo urgente a lo informativo y solo incluye lo que tiene cantidad", () => {
    const r = { ...cero, docs_por_vencer: 5, servicios_hoy: 2, docs_vencidos: 2, gastos_pendientes: 1, novedades_criticas: 1 };
    expect(construirAgenda(r, "admin").map((i) => i.clave)).toEqual(["docs-venc", "nov-crit", "docs-prox", "gastos", "srv-hoy"]);
  });

  it("la cifra va aparte y el texto concuerda con ella (sin repetir el número)", () => {
    const [uno] = construirAgenda({ ...cero, docs_vencidos: 1 }, "admin");
    const [varios] = construirAgenda({ ...cero, docs_vencidos: 3 }, "admin");
    expect([uno?.valor, uno?.texto]).toEqual(["1", "documento vencido"]);
    expect([varios?.valor, varios?.texto]).toEqual(["3", "documentos vencidos"]);
    expect(uno?.texto).not.toMatch(/\d/);
  });

  it("el rol «consulta» solo mira: no se le piden aprobaciones ni revisiones", () => {
    const r = { ...cero, gastos_pendientes: 3, cargas_a_revisar: 2, lecturas_a_revisar: 1, docs_vencidos: 1 };
    expect(construirAgenda(r, "consulta", 50).map((i) => i.clave)).toEqual(["docs-venc"]);
    // Las aprobaciones de gastos son de admin y gerente: al operador (que carga gastos pero no los aprueba) no se le piden.
    expect(construirAgenda(r, "operador", 50).map((i) => i.clave)).toEqual(["docs-venc", "cargas", "lecturas", "prev"]);
  });

  it("las aprobaciones de gastos solo aparecen para admin y gerente", () => {
    const r = { ...cero, gastos_pendientes: 2 };
    for (const rol of ["admin", "gerente"] as const) expect(construirAgenda(r, rol).map((i) => i.clave)).toEqual(["gastos"]);
    for (const rol of ["operador", "consulta", "chofer"] as const) expect(construirAgenda(r, rol)).toEqual([]);
  });

  it("el cumplimiento del preventivo solo aparece si está por debajo de 80 %", () => {
    expect(construirAgenda(cero, "admin", 95)).toEqual([]);
    expect(construirAgenda(cero, "admin", 80)).toEqual([]);
    const [p] = construirAgenda(cero, "admin", 72.5);
    expect(p).toMatchObject({ clave: "prev", valor: "72,5 %", tono: "aviso", href: "/mantenimiento/planes" });
  });

  it("cada item lleva a la pantalla donde se resuelve", () => {
    const items = construirAgenda({ ...cero, docs_vencidos: 1, licencias_vencidas: 1, gastos_pendientes: 1, servicios_hoy: 1 }, "admin");
    expect(Object.fromEntries(items.map((i) => [i.clave, i.href]))).toEqual({ "docs-venc": "/vehiculos", "lic-venc": "/choferes", gastos: "/gastos?estado=pendiente", "srv-hoy": "/servicios?estado=programado" });
  });
});

describe("segmentosFlota", () => {
  it("omite estados sin vehículos y calcula el total", () => {
    const s = segmentosFlota({ vehiculos_activos: 11, vehiculos_en_taller: 2, vehiculos_fuera_servicio: 0 });
    expect(s.total).toBe(13);
    expect(s.segmentos.map((x) => [x.clave, x.cantidad])).toEqual([["activos", 11], ["taller", 2]]);
  });
  it("sin vehículos el total es 0 y no hay segmentos", () => {
    expect(segmentosFlota({ vehiculos_activos: 0, vehiculos_en_taller: 0, vehiculos_fuera_servicio: 0 })).toMatchObject({ total: 0, segmentos: [] });
  });
});
