import { describe, expect, it } from "vitest";
import { choferSchema, datosPersonalesSchema } from "./schemas";

describe("choferSchema", () => {
  it("acepta datos mínimos y convierte vacíos a null", () => {
    expect(choferSchema.parse({ nombre: "Ana", apellido: "Gómez", licencia_vencimiento: "" })).toMatchObject({ legajo: null, licencia_vencimiento: null });
  });
  it("rechaza fechas inválidas", () => {
    expect(choferSchema.safeParse({ nombre: "Ana", apellido: "G", licencia_vencimiento: "31/12/2030" }).success).toBe(false);
  });
});

describe("datosPersonalesSchema", () => {
  it("limpia DNI y valida CUIL con dígito verificador", () => {
    const r = datosPersonalesSchema.parse({ dni: "12.345.678", cuil: "20-12345678-6", fecha_nacimiento: "1980-01-01" });
    expect(r).toMatchObject({ dni: "12345678", cuil: "20123456786" });
    expect(datosPersonalesSchema.safeParse({ dni: "123" }).success).toBe(false);
    expect(datosPersonalesSchema.safeParse({ cuil: "20123456780" }).success).toBe(false);
  });
  it("la fecha de nacimiento debe ser pasada", () => {
    expect(datosPersonalesSchema.safeParse({ fecha_nacimiento: "2999-01-01" }).success).toBe(false);
  });
});
