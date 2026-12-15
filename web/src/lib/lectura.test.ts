import { describe, expect, it } from "vitest";
import { ErrorDeLectura, fila, filas, listado } from "./lectura";

describe("filas", () => {
  it("devuelve las filas cuando la consulta salió bien", () => {
    expect(filas({ data: [{ id: "1" }, { id: "2" }], error: null }, "los vehículos")).toHaveLength(2);
  });

  it("sin resultados devuelve una lista vacía: no hay nada que mostrar, y no es una falla", () => {
    expect(filas({ data: [], error: null }, "los vehículos")).toEqual([]);
    expect(filas({ data: null, error: null }, "los vehículos")).toEqual([]);
  });

  it("si la consulta falló corta, en vez de hacer pasar la falla por «no hay nada»", () => {
    const roto = { data: null, error: { code: "42703", message: 'column vehiculos.combustibles does not exist' } };
    expect(() => filas(roto, "los vehículos")).toThrow(ErrorDeLectura);
  });

  it("el mensaje dice qué se quiso leer y por qué no se pudo, para el registro del servidor", () => {
    const roto = { data: null, error: { code: "42703", message: "column vehiculos.combustibles does not exist" } };
    expect(() => filas(roto, "los vehículos"))
      .toThrow("No se pudieron leer los vehículos: column vehiculos.combustibles does not exist (42703)");
  });

  it("corta aunque la base haya devuelto filas junto con el error", () => {
    expect(() => filas({ data: [{ id: "1" }], error: { message: "se cortó la conexión" } }, "los gastos")).toThrow(ErrorDeLectura);
  });
});

describe("fila", () => {
  it("devuelve la fila encontrada", () => {
    expect(fila({ data: { id: "1" }, error: null }, "el vehículo")).toEqual({ id: "1" });
  });

  it("no encontrarla devuelve null: puede no existir, o RLS no dejar verla", () => {
    expect(fila({ data: null, error: null }, "el vehículo")).toBeNull();
  });

  it("si la consulta falló corta, con el mensaje en singular", () => {
    expect(() => fila({ data: null, error: { code: "08006", message: "connection failure" } }, "el vehículo"))
      .toThrow("No se pudo leer el vehículo: connection failure (08006)");
  });
});

describe("ErrorDeLectura", () => {
  it("guarda el código de Postgres, para poder distinguirlo después", () => {
    const e = new ErrorDeLectura("No se pudieron leer los gastos", { code: "42501", message: "permission denied" });
    expect(e.codigo).toBe("42501");
    expect(e.name).toBe("ErrorDeLectura");
  });

  it("sin código, el mensaje no queda con un paréntesis vacío", () => {
    const e = new ErrorDeLectura("No se pudieron leer los gastos", { message: "falló la red" });
    expect(e.message).toBe("No se pudieron leer los gastos: falló la red");
  });
});

describe("listado", () => {
  it("devuelve las filas y el total que informó la base", () => {
    const r = listado({ data: [{ id: "1" }, { id: "2" }], count: 749, error: null }, "las cargas");
    expect(r.filas).toHaveLength(2);
    expect(r.total).toBe(749);
  });

  it("sin resultados devuelve lista vacía y total cero", () => {
    expect(listado({ data: [], count: 0, error: null }, "las cargas")).toEqual({ filas: [], total: 0 });
  });

  it("si la base no informó el total, cuenta las filas que llegaron", () => {
    // Nunca debería pasar (se pide `count: exact`), pero antes de inventar un número es preferible
    // el único que se conoce con certeza: el de las filas que están a la vista.
    expect(listado({ data: [{ id: "1" }], count: null, error: null }, "las cargas").total).toBe(1);
  });

  it("el total puede ser mayor que las filas: eso es que el límite recortó", () => {
    const r = listado({ data: [{ id: "1" }], count: 100, error: null }, "las cargas");
    expect(r.total).toBeGreaterThan(r.filas.length);
  });

  it("si la consulta falló corta, aunque haya traído un total", () => {
    expect(() => listado({ data: null, count: 5, error: { code: "42703", message: "column does not exist" } }, "las cargas"))
      .toThrow(ErrorDeLectura);
  });
});
