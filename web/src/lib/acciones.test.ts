import { describe, expect, it } from "vitest";

// `acciones.ts` importa next/navigation: se simula para probar solo la traducción de errores.
import { vi } from "vitest";
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
const { mensajeDeError } = await import("./acciones");

const dup = (indice: string) => ({ code: "23505", message: `duplicate key value violates unique constraint "${indice}"` });

describe("mensajeDeError · duplicados", () => {
  it("nombra el campo repetido según el índice único", () => {
    expect(mensajeDeError(dup("choferes_legajo_uq"))).toBe("Ya existe un registro con el legajo que ingresaste.");
    expect(mensajeDeError(dup("servicios_numero_uq"))).toBe("Ya existe un registro con el número de servicio que ingresaste.");
    expect(mensajeDeError(dup("vehiculos_patente_uq"))).toContain("la patente");
    expect(mensajeDeError(dup("proveedores_cuit_uq"))).toContain("el CUIT");
  });
  it("sin índice conocido, un mensaje genérico (sin listar campos que no vienen al caso)", () => {
    expect(mensajeDeError(dup("otro_uq"))).toBe("Ya existe un registro con esos datos.");
  });
});
