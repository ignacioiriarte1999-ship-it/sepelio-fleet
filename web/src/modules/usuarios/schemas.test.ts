import { describe, expect, it } from "vitest";
import { errorAuth, leerAlta, leerCambio, leerEdicion, nombreRol } from "./schemas";

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const alta = { email: " Juan.Perez@Empresa.com ", nombre: "Juan", apellido: "Pérez", rol: "operador", clave: "temporal2026", chofer_id: "" };

describe("alta de usuario", () => {
  it("normaliza el correo y acepta sin ficha de chofer", () => {
    const r = leerAlta(form(alta));
    expect(r.success && r.data).toMatchObject({ email: "juan.perez@empresa.com", chofer_id: null, rol: "operador" });
  });
  it("exige contraseña de 10+ caracteres con letras y números", () => {
    expect(leerAlta(form({ ...alta, clave: "corta1" })).error?.issues[0]?.message).toMatch(/10 caracteres/);
    expect(leerAlta(form({ ...alta, clave: "soloLetrasLargas" })).error?.issues[0]?.message).toMatch(/letras y números/);
    expect(leerAlta(form({ ...alta, clave: "1234567890" })).error?.issues[0]?.message).toMatch(/letras y números/);
  });
  it("solo vincula una ficha de chofer si el rol es chofer", () => {
    const id = "6f1c2b9e-3a4d-4e5f-8a7b-9c0d1e2f3a4b";
    expect(leerAlta(form({ ...alta, chofer_id: id })).success).toBe(false);
    expect(leerAlta(form({ ...alta, rol: "chofer", chofer_id: id })).success).toBe(true);
  });
  it("rechaza rol inventado y nombre vacío", () => {
    expect(leerAlta(form({ ...alta, rol: "root" })).success).toBe(false);
    expect(leerAlta(form({ ...alta, nombre: "  " })).error?.issues[0]?.message).toBe("Completá el nombre");
  });
});

describe("edición y cambio de contraseña", () => {
  it("lee la casilla de activo", () => {
    const r = leerEdicion(form({ nombre: "Ana", apellido: "Gómez", rol: "gerente", activo: "on" }));
    expect(r.success && r.data.activo).toBe(true);
    const r2 = leerEdicion(form({ nombre: "Ana", apellido: "Gómez", rol: "gerente" }));
    expect(r2.success && r2.data.activo).toBe(false);
  });
  it("las nuevas tienen que coincidir y ser distintas de la actual", () => {
    expect(leerCambio(form({ actual: "temporal2026", clave: "nueva2026abc", repetir: "nueva2026abd" })).error?.issues[0]?.message).toMatch(/no coinciden/);
    expect(leerCambio(form({ actual: "temporal2026", clave: "temporal2026", repetir: "temporal2026" })).error?.issues[0]?.message).toMatch(/distinta/);
    expect(leerCambio(form({ actual: "temporal2026", clave: "nueva2026abc", repetir: "nueva2026abc" })).success).toBe(true);
  });
});

describe("mensajes", () => {
  it("traduce errores de Supabase Auth sin mostrar texto técnico", () => {
    expect(errorAuth("A user with this email address has already been registered", "email_exists")).toBe("Ya existe un usuario con ese correo.");
    expect(errorAuth("New password should be different from the old password.")).toMatch(/distinta/);
    expect(errorAuth("Database error creating new user")).toMatch(/No se pudo/);
  });
  it("nombre de rol legible", () => {
    expect(nombreRol("admin")).toBe("Administrador");
    expect(nombreRol("x")).toBe("x");
  });
});
