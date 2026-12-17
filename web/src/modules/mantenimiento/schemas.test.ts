import { describe, expect, it } from "vitest";
import { cierreSchema, itemSchema, ordenEdicionSchema, ordenSchema, planSchema } from "./schemas";

const V = "11111111-1111-4111-8111-111111111111";
const base = { vehiculo_id: V, tipo: "preventivo", fecha_ingreso: "2026-11-10", km: "", descripcion: "Cambio de aceite", proveedor_id: "", plan_id: "", costo_mano_obra: "", costo_repuestos: "1500.5" };

describe("ordenSchema", () => {
  it("costos vacíos valen 0, km vacío es null", () => {
    expect(ordenSchema.parse(base)).toMatchObject({ km: null, costo_mano_obra: 0, costo_repuestos: 1500.5, proveedor_id: null });
  });
  it("km informado debe ser entero no negativo", () => {
    expect(ordenSchema.parse({ ...base, km: "12000" }).km).toBe(12000);
    for (const km of ["12.5", "-1", "abc"]) expect(ordenSchema.safeParse({ ...base, km }).success).toBe(false);
  });
  it("rechaza costos negativos o no numéricos y descripción vacía", () => {
    expect(ordenSchema.safeParse({ ...base, costo_mano_obra: "-1" }).success).toBe(false);
    expect(ordenSchema.safeParse({ ...base, costo_repuestos: "x" }).success).toBe(false);
    expect(ordenSchema.safeParse({ ...base, descripcion: "  " }).success).toBe(false);
  });
});

describe("cierreSchema / itemSchema", () => {
  it("el cierre exige fecha de egreso válida", () => {
    expect(cierreSchema.safeParse({ fecha_egreso: "", costo_mano_obra: "", costo_repuestos: "" }).success).toBe(false);
    expect(cierreSchema.parse({ fecha_egreso: "2026-11-12", costo_mano_obra: "100", costo_repuestos: "" }).costo_repuestos).toBe(0);
  });
  it("el ítem exige concepto, cantidad > 0 y precio >= 0", () => {
    expect(itemSchema.parse({ concepto: "Filtro", cantidad: "2", precio_unitario: "0" })).toEqual({ concepto: "Filtro", cantidad: 2, precio_unitario: 0 });
    for (const x of [{ cantidad: "0" }, { cantidad: "" }, { precio_unitario: "" }, { precio_unitario: "-1" }, { concepto: " " }])
      expect(itemSchema.safeParse({ concepto: "Filtro", cantidad: "1", precio_unitario: "10", ...x }).success).toBe(false);
  });
});

describe("planSchema", () => {
  it("exige alcance (vehículo o tipo) e intervalo (km o días)", () => {
    expect(planSchema.safeParse({ tarea: "Aceite", vehiculo_id: V, tipo_vehiculo: "", intervalo_km: "10000", intervalo_dias: "" }).success).toBe(true);
    expect(planSchema.safeParse({ tarea: "Aceite", vehiculo_id: "", tipo_vehiculo: "", intervalo_km: "10000", intervalo_dias: "" }).success).toBe(false);
    expect(planSchema.safeParse({ tarea: "Aceite", vehiculo_id: V, tipo_vehiculo: "", intervalo_km: "", intervalo_dias: "" }).success).toBe(false);
    expect(planSchema.safeParse({ tarea: "Aceite", vehiculo_id: "", tipo_vehiculo: "funebre", intervalo_km: "", intervalo_dias: "180" }).success).toBe(true);
    expect(planSchema.safeParse({ tarea: "Aceite", vehiculo_id: V, tipo_vehiculo: "", intervalo_km: "0", intervalo_dias: "" }).success).toBe(false);
  });
});

describe("ordenEdicionSchema", () => {
  const base = { tipo: "correctivo", descripcion: " Cambio de embrague ", proveedor_id: "", costo_mano_obra: "80000", costo_repuestos: "" };
  it("acepta lo mutable y normaliza vacíos", () => {
    expect(ordenEdicionSchema.parse(base)).toEqual({
      tipo: "correctivo", descripcion: "Cambio de embrague", proveedor_id: null, costo_mano_obra: 80000, costo_repuestos: 0,
    });
  });
  it("no deja pasar lo que la base declara inmutable, ni aunque venga en el formulario", () => {
    const r = ordenEdicionSchema.parse({ ...base, vehiculo_id: "11111111-1111-4111-8111-111111111111", km: "999999", fecha_ingreso: "2020-01-01" });
    expect(r).not.toHaveProperty("vehiculo_id");
    expect(r).not.toHaveProperty("km");
    expect(r).not.toHaveProperty("fecha_ingreso");
  });
  it("rechaza una descripción vacía y un costo negativo", () => {
    expect(ordenEdicionSchema.safeParse({ ...base, descripcion: "  " }).success).toBe(false);
    expect(ordenEdicionSchema.safeParse({ ...base, costo_mano_obra: "-1" }).success).toBe(false);
  });
});
