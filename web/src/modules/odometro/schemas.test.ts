import { describe, expect, it } from "vitest";
import { lecturaSchema } from "./schemas";

describe("lecturaSchema", () => {
  it("convierte la fecha de Argentina a ISO", () => {
    expect(lecturaSchema.parse({ km: "1500", fecha_hora: "2026-11-20T10:00" })).toEqual({ km: 1500, fecha_hora: "2026-11-20T13:00:00.000Z" });
  });
  it("rechaza km vacío, decimal o negativo y fechas inválidas", () => {
    for (const km of ["", " ", "10.5", "-3", "x"]) expect(lecturaSchema.safeParse({ km, fecha_hora: "2026-11-20T10:00" }).success).toBe(false);
    expect(lecturaSchema.safeParse({ km: "10", fecha_hora: "ayer" }).success).toBe(false);
  });
});
