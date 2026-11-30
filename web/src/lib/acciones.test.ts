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

describe("mensajeDeError · asignaciones", () => {
  it("dice si el solapamiento es del vehículo o del chofer", () => {
    const sol = (c: string) => ({ code: "23P01", message: `conflicting key value violates exclusion constraint "${c}"` });
    expect(mensajeDeError(sol("asignaciones_vehiculo_sin_solape"))).toBe("El vehículo ya tiene una asignación que se superpone en ese horario.");
    expect(mensajeDeError(sol("asignaciones_chofer_sin_solape"))).toBe("El chofer ya tiene una asignación que se superpone en ese horario.");
    expect(mensajeDeError(sol("otra"))).toContain("el vehículo o el chofer están ocupados");
  });
  it("traduce el CHECK del km de la asignación y no deja pasar textos técnicos", () => {
    const chk = (c: string) => ({ code: "23514", message: `new row for relation "asignaciones" violates check constraint "${c}"` });
    expect(mensajeDeError(chk("asignaciones_km_ck"))).toBe("El km de llegada no puede ser menor al km de salida.");
    expect(mensajeDeError(chk("otro_ck"))).not.toMatch(/constraint|relation/);
    // Los mensajes en español de los triggers (también 23514) se conservan.
    expect(mensajeDeError({ code: "23514", message: "Kilometraje inconsistente: 100 km es menor a la lectura anterior (500 km)" })).toBe("Kilometraje inconsistente: 100 km es menor a la lectura anterior (500 km)");
  });
});
