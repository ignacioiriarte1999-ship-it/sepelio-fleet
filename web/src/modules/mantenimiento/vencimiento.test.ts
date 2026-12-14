import { describe, expect, it } from "vitest";
import { anticipacionDeReglas, calcularVencimiento, describirVencimiento, porUrgencia, type Anticipacion, type Historial } from "./vencimiento";

const HOY = "2026-12-14";
const nuevo: Historial = { ultFecha: null, ultKm: null, fechaAlta: "2026-01-01", kmInicial: 50_000, kmActual: 58_000 };
/** Anticipación de ejemplo (la real sale de las reglas: la que viene cargada avisa 15 días y 1.000 km antes). */
const ANT: Anticipacion = { km: 500, dias: 30 };
const calc = (km: number | null, dias: number | null, h = nuevo, ant = ANT) =>
  calcularVencimiento({ intervalo_km: km, intervalo_dias: dias }, h, HOY, ant);

describe("anticipacionDeReglas", () => {
  it("toma el aviso más temprano de las reglas activas, según con qué base avisa cada una", () => {
    expect(anticipacionDeReglas([
      { base: "fecha", anticipaciones_dias: [30, 15, 7], anticipacion_km: null },
      { base: "km", anticipaciones_dias: [], anticipacion_km: 500 },
      { base: "ambos", anticipaciones_dias: [45], anticipacion_km: 1_000 },
    ])).toEqual({ dias: 45, km: 1_000 });
  });
  it("una regla por km no aporta días, y una por fecha no aporta km", () => {
    expect(anticipacionDeReglas([{ base: "km", anticipaciones_dias: [90], anticipacion_km: 500 }])).toEqual({ dias: null, km: 500 });
    expect(anticipacionDeReglas([{ base: "fecha", anticipaciones_dias: [30], anticipacion_km: 800 }])).toEqual({ dias: 30, km: null });
  });
  it("sin reglas no hay anticipación: nada llega a «próximo»", () => {
    expect(anticipacionDeReglas([])).toEqual({ dias: null, km: null });
    expect(calc(10_000, 365, nuevo, { km: null, dias: null }).estado).toBe("al_dia");
  });
});

describe("calcularVencimiento", () => {
  it("sin service previo cuenta desde la primera lectura y el alta (como el motor de recordatorios)", () => {
    expect(calc(10_000, 365)).toMatchObject({ km: 60_000, faltanKm: 2_000, fecha: "2027-01-01", faltanDias: 18, estado: "proximo" });
  });
  it("con service cerrado cuenta desde su km y su fecha de egreso", () => {
    expect(calc(10_000, null, { ...nuevo, ultFecha: "2026-10-01", ultKm: 55_000 })).toMatchObject({ km: 65_000, faltanKm: 7_000, fecha: null, estado: "al_dia" });
  });
  it("vence por lo que llegue primero: km o días", () => {
    expect(calc(5_000, 365).estado).toBe("vencido");
    expect(calc(50_000, 300).estado).toBe("vencido");
  });
  it("llegar justo al km ya cuenta como vencido; la fecha de hoy todavía no", () => {
    expect(calc(8_000, null).estado).toBe("vencido");
    expect(calc(null, 347)).toMatchObject({ faltanDias: 0, estado: "proximo" });
  });
  it("«próximo» sigue a la anticipación configurada, no a un valor fijo", () => {
    expect(calc(10_000, null).estado).toBe("al_dia");                            // faltan 2.000 km, avisa a los 500
    expect(calc(10_000, null, nuevo, { km: 3_000, dias: null }).estado).toBe("proximo");
  });
  it("sin lecturas de odómetro la base es 0 km", () => {
    expect(calc(10_000, null, { ...nuevo, kmInicial: null, kmActual: 0 }).km).toBe(10_000);
  });
});

describe("describirVencimiento", () => {
  const d = (km: number | null, dias: number | null) => describirVencimiento(calc(km, dias));
  it("explica cuánto falta o cuánto se pasó", () => {
    expect(d(10_000, 365)).toBe("faltan 2.000 km o 18 días");
    expect(d(5_000, null)).toBe("vencido hace 3.000 km");
    expect(d(5_000, 300)).toBe("vencido hace 3.000 km y 47 días");
    expect(d(8_000, null)).toBe("vencido: llegó al km");
    expect(d(null, 347)).toBe("vence hoy");
    expect(d(null, 348)).toBe("falta 1 día");
  });
});

describe("porUrgencia", () => {
  it("ordena vencidos, después próximos, después al día", () => {
    const planes = [
      { n: "al día", venc: calc(30_000, null) },
      { n: "vencido", venc: calc(5_000, null) },
      { n: "próximo", venc: calc(8_400, null) },
    ];
    expect(planes.sort(porUrgencia).map((p) => p.n)).toEqual(["vencido", "próximo", "al día"]);
  });
});
