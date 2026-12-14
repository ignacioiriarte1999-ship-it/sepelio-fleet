import { describe, expect, it } from "vitest";
import { cuitValido, motivo, motivoSchema, PATENTE } from "./validacion";
import { estadoVencimiento, formatoFecha, hoyAR } from "./fechas";
import { puede, NAVEGACION, ESCRITURA_FLOTA } from "./permisos";

describe("cuitValido", () => {
  it("acepta CUIT con dígito verificador correcto, con o sin guiones", () => {
    expect(cuitValido("20123456786")).toBe(true);
    expect(cuitValido("20-12345678-6")).toBe(true);
  });
  it("rechaza dígito verificador erróneo, largo incorrecto y vacío", () => {
    expect(cuitValido("20123456787")).toBe(false);
    expect(cuitValido("2012345678")).toBe(false);
    expect(cuitValido("")).toBe(false);
  });
});

describe("PATENTE", () => {
  it.each(["AAA123", "AB123CD"])("acepta %s", (p) => expect(PATENTE.test(p)).toBe(true));
  it.each(["aaa123", "AA1234", "A1B2C3", "AAA12", "AB-123-CD"])("rechaza %s", (p) => expect(PATENTE.test(p)).toBe(false));
});

describe("estadoVencimiento", () => {
  it("clasifica por fecha sin zonas horarias", () => {
    expect(estadoVencimiento(null, "2026-11-26")).toBe("sin_fecha");
    expect(estadoVencimiento("2026-11-25", "2026-11-26")).toBe("vencido");
    expect(estadoVencimiento("2026-11-26", "2026-11-26")).toBe("por_vencer");
    expect(estadoVencimiento("2026-12-26", "2026-11-26")).toBe("por_vencer");
    expect(estadoVencimiento("2026-12-27", "2026-11-26")).toBe("vigente");
  });
  it("hoyAR usa la fecha de Argentina (UTC-3)", () => {
    expect(hoyAR(new Date("2026-11-27T01:30:00Z"))).toBe("2026-11-26");
  });
  it("formatea dd/mm/aaaa", () => expect(formatoFecha("2026-03-09")).toBe("09/03/2026"));
});

describe("permisos de interfaz", () => {
  it("solo admin y operador escriben maestros de flota", () => {
    expect(puede("admin", ESCRITURA_FLOTA)).toBe(true);
    expect(puede("operador", ESCRITURA_FLOTA)).toBe(true);
    for (const r of ["gerente", "chofer", "consulta"] as const) expect(puede(r, ESCRITURA_FLOTA)).toBe(false);
    expect(puede(undefined, ESCRITURA_FLOTA)).toBe(false);
  });
  it("Usuarios solo se ofrece a admin", () => {
    expect(NAVEGACION.find((n) => n.href === "/configuracion/usuarios")?.roles).toEqual(["admin"]);
  });
});

describe("motivo de una anulación", () => {
  it("exige al menos 5 caracteres reales y no acepta el campo vacío", () => {
    for (const v of ["  ab  ", "", "    ", null, undefined]) expect(motivo.safeParse(v).success).toBe(false);
    expect(motivo.parse("  Alta duplicada  ")).toBe("Alta duplicada");
    expect(motivo.safeParse("x".repeat(301)).success).toBe(false);
  });
  it("en forma de formulario entero valida el mismo campo", () => {
    expect(motivoSchema.safeParse({ motivo: "Número cargado por error" }).success).toBe(true);
    expect(motivoSchema.safeParse({}).success).toBe(false);
  });
});
