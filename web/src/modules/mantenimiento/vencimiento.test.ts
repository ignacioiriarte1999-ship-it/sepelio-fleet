import { describe, expect, it } from "vitest";
import { calcularVencimiento, describirVencimiento, porUrgencia, type Historial } from "./vencimiento";

const HOY = "2026-12-14";
const nuevo: Historial = { ultFecha: null, ultKm: null, fechaAlta: "2026-01-01", kmInicial: 50_000, kmActual: 58_000 };

describe("calcularVencimiento", () => {
  it("sin service previo cuenta desde la primera lectura y el alta (como el motor de recordatorios)", () => {
    const v = calcularVencimiento({ intervalo_km: 10_000, intervalo_dias: 365 }, nuevo, HOY);
    expect(v).toMatchObject({ km: 60_000, faltanKm: 2_000, fecha: "2027-01-01", faltanDias: 18, estado: "proximo" });
  });
  it("con service cerrado cuenta desde su km y su fecha de egreso", () => {
    const v = calcularVencimiento({ intervalo_km: 10_000, intervalo_dias: null }, { ...nuevo, ultFecha: "2026-10-01", ultKm: 55_000 }, HOY);
    expect(v).toMatchObject({ km: 65_000, faltanKm: 7_000, fecha: null, estado: "al_dia" });
  });
  it("vence por lo que llegue primero: km o días", () => {
    expect(calcularVencimiento({ intervalo_km: 5_000, intervalo_dias: 365 }, nuevo, HOY).estado).toBe("vencido");
    expect(calcularVencimiento({ intervalo_km: 50_000, intervalo_dias: 300 }, nuevo, HOY).estado).toBe("vencido");
  });
  it("llegar justo al km ya cuenta como vencido; la fecha de hoy todavía no", () => {
    expect(calcularVencimiento({ intervalo_km: 8_000, intervalo_dias: null }, nuevo, HOY).estado).toBe("vencido");
    expect(calcularVencimiento({ intervalo_km: null, intervalo_dias: 347 }, nuevo, HOY)).toMatchObject({ faltanDias: 0, estado: "proximo" });
  });
  it("sin lecturas de odómetro la base es 0 km", () => {
    expect(calcularVencimiento({ intervalo_km: 10_000, intervalo_dias: null }, { ...nuevo, kmInicial: null, kmActual: 0 }, HOY).km).toBe(10_000);
  });
});

describe("describirVencimiento", () => {
  const d = (km: number | null, dias: number | null, hist = nuevo) => describirVencimiento(calcularVencimiento({ intervalo_km: km, intervalo_dias: dias }, hist, HOY));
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
      { n: "al día", venc: calcularVencimiento({ intervalo_km: 30_000, intervalo_dias: null }, nuevo, HOY) },
      { n: "vencido", venc: calcularVencimiento({ intervalo_km: 5_000, intervalo_dias: null }, nuevo, HOY) },
      { n: "próximo", venc: calcularVencimiento({ intervalo_km: 8_500, intervalo_dias: null }, nuevo, HOY) },
    ];
    expect(planes.sort(porUrgencia).map((p) => p.n)).toEqual(["vencido", "próximo", "al día"]);
  });
});
