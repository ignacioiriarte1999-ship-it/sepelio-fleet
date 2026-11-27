import { describe, expect, it } from "vitest";
import { aCsv, celdaCsv, mesAFecha, mesDe, rangoMeses, totalesFlota, totalesServicios, variacionPct, type FilaFlota, type FilaServicio } from "./kpi";

const fila = (o: Partial<FilaFlota>): FilaFlota => ({ vehiculo_id: "x", patente: "AAA111", km_recorridos: 0, km_medidos: null, litros_medidos: null, km_por_litro: null,
  costo_combustible: 0, costo_mantenimiento: 0, costo_gasto_directo: 0, costo_gasto_general: 0, costo_total: 0, costo_por_km: null,
  dias_vigente: 0, dias_en_taller: 0, disponibilidad_pct: null, ordenes_cerradas: 0, dias_inmovilizacion_prom: null, ...o });

describe("variacionPct", () => {
  it("calcula la variación con un decimal y no divide por cero", () => {
    expect(variacionPct(110, 100)).toBe(10);
    expect(variacionPct(90, 100)).toBe(-10);
    expect(variacionPct(100, 300)).toBe(-66.7);
    expect(variacionPct(5, 0)).toBeNull();
    expect(variacionPct(NaN, 10)).toBeNull();
  });
});

describe("rangoMeses", () => {
  it("valida formato, orden y máximo de 36 meses", () => {
    expect(rangoMeses("2025-03", "2025-04")).toEqual({ desde: "2025-03-01", hasta: "2025-04-01" });
    expect(rangoMeses("2025-03", "2025-03")).toEqual({ desde: "2025-03-01", hasta: "2025-03-01" });
    expect(rangoMeses("2025-04", "2025-03")).toBeNull();
    expect(rangoMeses("2025-13", "2025-14")).toBeNull();
    expect(rangoMeses("2025-3", "2025-04")).toBeNull();
    expect(rangoMeses(undefined, "2025-04")).toBeNull();
    expect(rangoMeses("2023-01", "2025-12")).not.toBeNull();       // 36 meses
    expect(rangoMeses("2023-01", "2026-01")).toBeNull();           // 37 meses
  });
  it("mesAFecha y mesDe", () => {
    expect(mesAFecha("2026-02")).toBe("2026-02-01");
    expect(mesAFecha("26-02")).toBeNull();
    expect(mesDe("2026-01-15", 1)).toBe("2025-12");
    expect(mesDe("2026-03-31", 0)).toBe("2026-03");
    expect(mesDe("2026-03-31", 14)).toBe("2025-01");
  });
});

describe("totalesFlota", () => {
  const filas = [
    fila({ patente: "A", km_recorridos: 600, km_medidos: 500, litros_medidos: 50, costo_combustible: 94000.1, costo_mantenimiento: 1500, costo_gasto_directo: 500, costo_gasto_general: 500, costo_total: 96500.1, dias_vigente: 61, dias_en_taller: 4, ordenes_cerradas: 1, dias_inmovilizacion_prom: 3 }),
    fila({ patente: "B", km_recorridos: 0, costo_gasto_general: 500.2, costo_total: 500.2, dias_vigente: 61, dias_en_taller: 0 }),
    fila({ patente: "C", km_recorridos: 400, km_medidos: 300, litros_medidos: 50, costo_combustible: 0.3, costo_total: 0.3, dias_vigente: 61, dias_en_taller: 2, ordenes_cerradas: 3, dias_inmovilizacion_prom: 5 }),
  ];
  const t = totalesFlota(filas);
  it("suma en centavos enteros: sin errores de coma flotante y conciliada con las filas", () => {
    expect(t.costo_total).toBe(97000.6);
    expect(t.costo_combustible).toBe(94000.4);
    expect(t.costo_gasto_general).toBe(1000.2);
  });
  it("los ratios usan los totales, no el promedio de ratios", () => {
    expect(t.km_recorridos).toBe(1000);
    expect(t.costo_por_km).toBe(97);                       // 97000,6 ÷ 1000 → 97,00
    expect(t.km_por_litro).toBe(8);                        // (500 + 300) ÷ (50 + 50)
    expect(t.disponibilidad_pct).toBe(96.7);               // 1 − 6 ÷ 183
  });
  it("la inmovilización media está ponderada por cantidad de órdenes", () => {
    expect(t.ordenes_cerradas).toBe(4);
    expect(t.dias_inmovilizacion_prom).toBe(4.5);          // (3×1 + 5×3) ÷ 4
  });
  it("sin datos no inventa ratios", () => {
    const v = totalesFlota([]);
    expect(v).toMatchObject({ costo_total: 0, costo_por_km: null, km_por_litro: null, disponibilidad_pct: null, dias_inmovilizacion_prom: null });
  });
});

describe("CSV", () => {
  it("neutraliza la inyección de fórmulas en textos (= + - @ tab retorno)", () => {
    for (const peligro of ["=CMD|' /C calc'!A0", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1"]) expect(celdaCsv(peligro).startsWith("'") || celdaCsv(peligro).startsWith('"\'')).toBe(true);
    expect(celdaCsv("Peaje")).toBe("Peaje");
  });
  it("los números negativos legítimos no se alteran y usan coma decimal", () => {
    expect(celdaCsv(-1500.5)).toBe("-1500,5");
    expect(celdaCsv(160.83)).toBe("160,83");
    expect(celdaCsv(null)).toBe("");
    expect(celdaCsv(NaN)).toBe("");
  });
  it("escapa separadores, comillas y saltos de línea", () => {
    expect(celdaCsv("a;b")).toBe('"a;b"');
    expect(celdaCsv('dijo "hola"')).toBe('"dijo ""hola"""');
    expect(celdaCsv("línea1\nlínea2")).toBe("línea1 línea2");
  });
  it("arma cabecera + filas con CRLF, separador «;» y celdas vacías para nulos", () => {
    const csv = aCsv([{ titulo: "Patente", valor: (f: { p: string; c: number | null }) => f.p }, { titulo: "$/km", valor: (f) => f.c }], [{ p: "AAA111", c: 160.83 }, { p: "=1+1", c: null }]);
    expect(csv).toBe("Patente;$/km\r\nAAA111;160,83\r\n'=1+1;\r\n");
  });
});

describe("totalesServicios", () => {
  const f = (o: Partial<FilaServicio>): FilaServicio => ({ servicio_id: "x", numero: "S", tipo: "traslado", estado: "finalizado", inicio: "2026-11-01T00:00:00Z", fin: null, horas: null,
    vehiculos_usados: 1, km_recorridos: 0, costo_combustible: 0, costo_gasto_directo: 0, costo_gasto_general: 0, costo_total: 0, costo_por_km: null, ...o });
  const filas = [f({ km_recorridos: 100, costo_combustible: 10000.1, costo_gasto_directo: 2500, costo_gasto_general: 250.2, costo_total: 12750.3 }),
                 f({ km_recorridos: 300, costo_gasto_general: 750.4, costo_total: 750.4 }), f({ costo_total: 0.3, costo_combustible: 0.3 })];
  const t = totalesServicios(filas);
  it("suma en centavos enteros y concilia con las filas", () => {
    expect(t.costo_total).toBe(13501);
    expect(t.costo_combustible).toBe(10000.4);
    expect(t.costo_gasto_general).toBe(1000.6);
    expect(t.servicios).toBe(3);
  });
  it("el costo por km y el promedio usan los totales", () => {
    expect(t.km_recorridos).toBe(400);
    expect(t.costo_por_km).toBe(33.75);                      // 13.501 ÷ 400
    expect(t.costo_promedio).toBe(4500.33);                  // 13.501 ÷ 3
  });
  it("sin datos no inventa promedios", () => {
    expect(totalesServicios([])).toMatchObject({ servicios: 0, costo_total: 0, costo_promedio: null, costo_por_km: null });
  });
});
