import { describe, expect, it } from "vitest";
import { ahoraLocalAR, formatoFechaHora, formatoFechaLarga, formatoMes, instanteDesdeLocalAR } from "./fechas";

describe("fechas de Argentina", () => {
  it("ahoraLocalAR da AAAA-MM-DDTHH:mm en UTC-3", () => {
    expect(ahoraLocalAR(new Date("2026-11-27T01:05:00Z"))).toBe("2026-11-26T22:05");
  });
  it("instanteDesdeLocalAR convierte a UTC y rechaza formatos raros", () => {
    expect(instanteDesdeLocalAR("2026-11-26T22:05")).toBe("2026-11-27T01:05:00.000Z");
    expect(instanteDesdeLocalAR("2026-11-26 22:05")).toBeNull();
    expect(instanteDesdeLocalAR("2026-13-40T99:99")).toBeNull();
  });
  it("es reversible con ahoraLocalAR", () => {
    const ahora = new Date("2026-06-15T15:20:00Z");
    expect(new Date(instanteDesdeLocalAR(ahoraLocalAR(ahora))!).getTime()).toBe(Math.floor(ahora.getTime() / 60000) * 60000);
  });
  it("formatoFechaHora muestra hora argentina y guion si falta", () => {
    expect(formatoFechaHora(null)).toBe("—");
    expect(formatoFechaHora("2026-11-27T01:05:00Z")).toContain("22:05");
  });
});

describe("fechas en texto", () => {
  it("formatoFechaLarga da el día de la semana sin depender de la zona horaria", () => {
    expect(formatoFechaLarga("2026-11-30")).toBe("lunes, 30 de noviembre");
    expect(formatoFechaLarga("2027-01-01")).toBe("viernes, 1 de enero");
  });
  it("formatoMes", () => {
    expect(formatoMes("2026-11")).toBe("noviembre de 2026");
    expect(formatoMes("2027-03")).toBe("marzo de 2027");
  });
});
