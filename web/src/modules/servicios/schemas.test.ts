import { describe, expect, it } from "vitest";
import { AVISO_PRIVACIDAD, finalizarSchema, motivoSchema, servicioEdicionSchema, servicioSchema } from "./schemas";

const base = { numero: " srv-2027/0001 ", tipo: "traslado", inicio: "2026-11-20T09:00", fin: "", origen: " Sala ", destino: "", observaciones: "" };

describe("servicioSchema", () => {
  it("normaliza el número a mayúsculas, la fecha a hora argentina y los vacíos a null", () => {
    expect(servicioSchema.parse(base)).toMatchObject({ numero: "SRV-2027/0001", tipo: "traslado", inicio: "2026-11-20T12:00:00.000Z", fin: null, origen: "Sala", destino: null, observaciones: null });
  });
  it("acepta los números típicos y rechaza los inválidos (los mismos que la base)", () => {
    for (const ok of ["AB", "1234", "A.B_C-D/9", "X".repeat(30)]) expect(servicioSchema.safeParse({ ...base, numero: ok }).success, ok).toBe(true);
    for (const mal of ["", "A", "-AB", "AB CD", "AB;CD", "X".repeat(31), "ÁB12", "AB'--"]) expect(servicioSchema.safeParse({ ...base, numero: mal }).success, mal).toBe(false);
  });
  it("el fin debe ser posterior al inicio y las fechas válidas", () => {
    expect(servicioSchema.safeParse({ ...base, fin: "2026-11-20T08:00" }).success).toBe(false);
    expect(servicioSchema.safeParse({ ...base, fin: "2026-11-20T09:00" }).success).toBe(false);
    expect(servicioSchema.safeParse({ ...base, fin: "2026-11-20T12:00" }).success).toBe(true);
    expect(servicioSchema.safeParse({ ...base, inicio: "ayer" }).success).toBe(false);
  });
  it("valida tipo y largos máximos", () => {
    expect(servicioSchema.safeParse({ ...base, tipo: "paseo" }).success).toBe(false);
    expect(servicioSchema.safeParse({ ...base, observaciones: "x".repeat(501) }).success).toBe(false);
    expect(servicioSchema.safeParse({ ...base, origen: "x".repeat(201) }).success).toBe(false);
  });
  it("no deja inyectar el estado desde el formulario (siempre nace programado)", () => {
    const r = servicioSchema.parse({ ...base, estado: "finalizado" }) as Record<string, unknown>;
    expect("estado" in r).toBe(false);
  });
  it("el esquema no tiene campos de datos personales (diseño: solo datos operativos)", () => {
    const campos = Object.keys(servicioSchema.parse(base));
    expect(campos.filter((c) => /nombre|apellido|dni|fallecid|famil|contacto|telefono|domicilio/.test(c))).toEqual([]);
    expect(AVISO_PRIVACIDAD).toContain("No escribas nombres");
  });
});

describe("edición, fin y motivo", () => {
  it("la edición no admite cambiar el número", () => {
    const r = servicioEdicionSchema.parse({ ...base, numero: "OTRO" }) as Record<string, unknown>;
    expect("numero" in r).toBe(false);
  });
  it("finalizar exige una hora de fin válida", () => {
    expect(finalizarSchema.parse({ fin: "2026-11-20T15:00" }).fin).toBe("2026-11-20T18:00:00.000Z");
    expect(finalizarSchema.safeParse({ fin: "" }).success).toBe(false);
  });
  it("anular exige motivo", () => {
    expect(motivoSchema.safeParse({ motivo: " ab " }).success).toBe(false);
    expect(motivoSchema.safeParse({ motivo: "Número cargado por error" }).success).toBe(true);
  });
});
