import { describe, expect, it } from "vitest";
import { proveedorSchema } from "./schemas";

const base = { razon_social: "Taller Pérez", cuit: "20-12345678-6", tipo: "taller", contacto: "", telefono: "", email: "" };

describe("proveedorSchema", () => {
  it("limpia el CUIT a dígitos y lo valida", () => {
    expect(proveedorSchema.parse(base).cuit).toBe("20123456786");
    expect(proveedorSchema.safeParse({ ...base, cuit: "20-12345678-0" }).success).toBe(false);
  });
  it("el CUIT es opcional", () => expect(proveedorSchema.parse({ ...base, cuit: "" }).cuit).toBeNull());
  it("valida correo y razón social", () => {
    expect(proveedorSchema.safeParse({ ...base, email: "no-es-correo" }).success).toBe(false);
    expect(proveedorSchema.safeParse({ ...base, razon_social: "  " }).success).toBe(false);
  });
});
