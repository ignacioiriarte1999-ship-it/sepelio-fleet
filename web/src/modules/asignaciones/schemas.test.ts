import { describe, expect, it } from "vitest";
import { asignacionSchema, cerrarSchema } from "./schemas";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const base = { vehiculo_id: A, chofer_id: B, tipo: "servicio", inicio: "2026-11-20T08:00", fin: "", referencia_servicio: "", observaciones: "" };

describe("asignacionSchema", () => {
  it("convierte a instantes ISO y deja fin/observaciones vacíos como null", () => {
    const r = asignacionSchema.parse(base);
    expect(r).toMatchObject({ inicio: "2026-11-20T11:00:00.000Z", fin: null, referencia_servicio: null });
  });
  it("el fin debe ser posterior al inicio", () => {
    expect(asignacionSchema.safeParse({ ...base, fin: "2026-11-20T07:00" }).success).toBe(false);
    expect(asignacionSchema.safeParse({ ...base, fin: "2026-11-20T08:00" }).success).toBe(false);
    expect(asignacionSchema.safeParse({ ...base, fin: "2026-11-20T12:00" }).success).toBe(true);
  });
  it("rechaza ids inválidos y tipos desconocidos", () => {
    expect(asignacionSchema.safeParse({ ...base, vehiculo_id: "x" }).success).toBe(false);
    expect(asignacionSchema.safeParse({ ...base, tipo: "paseo" }).success).toBe(false);
  });
});

describe("kmSchema", () => {
  it("exige entero no negativo", () => {
    expect(cerrarSchema.parse({ km: "1500" }).km).toBe(1500);
    expect(cerrarSchema.safeParse({ km: "1500.5" }).success).toBe(false);
    expect(cerrarSchema.safeParse({ km: "-1" }).success).toBe(false);
    expect(cerrarSchema.safeParse({ km: "" }).success).toBe(false);
  });
});
