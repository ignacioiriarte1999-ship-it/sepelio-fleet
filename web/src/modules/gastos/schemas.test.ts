import { describe, expect, it } from "vitest";
import { distribucionSchema, gastoEdicionSchema, gastoSchema, lineasManuales } from "./schemas";

const SRV = "55555555-5555-4555-8555-555555555555";

const C = "11111111-1111-4111-8111-111111111111";
const V1 = "22222222-2222-4222-8222-222222222222";
const V2 = "33333333-3333-4333-8333-333333333333";
const base = { tipo_gasto: "directo", categoria_id: C, fecha: "2026-11-10", importe: "1500.50", descripcion: "Peaje", proveedor_id: "", nro_comprobante: "", vehiculo_id: V1 };

describe("gastoSchema", () => {
  it("un gasto directo exige vehículo y uno general lo prohíbe", () => {
    expect(gastoSchema.safeParse(base).success).toBe(true);
    expect(gastoSchema.safeParse({ ...base, vehiculo_id: "" }).success).toBe(false);
    expect(gastoSchema.safeParse({ ...base, tipo_gasto: "general" }).success).toBe(false);
    expect(gastoSchema.safeParse({ ...base, tipo_gasto: "general", vehiculo_id: "" }).success).toBe(true);
  });
  it("rechaza importe vacío, cero o negativo y fechas inválidas", () => {
    for (const importe of ["", " ", "0", "-5", "abc"]) expect(gastoSchema.safeParse({ ...base, importe }).success).toBe(false);
    expect(gastoSchema.safeParse({ ...base, fecha: "10/11/2026" }).success).toBe(false);
    expect(gastoSchema.safeParse({ ...base, fecha: "2026-02-31x" }).success).toBe(false);
  });
  it("no deja inyectar estado de aprobación desde el formulario", () => {
    const r = gastoSchema.parse({ ...base, estado_aprobacion: "aprobado", aprobado_por: V2 }) as Record<string, unknown>;
    expect("estado_aprobacion" in r || "aprobado_por" in r).toBe(false);
  });
});

describe("gastos imputados a servicios", () => {
  it("un gasto directo puede ir a un servicio, a un vehículo o a ambos, pero no a nada", () => {
    expect(gastoSchema.safeParse({ ...base, vehiculo_id: "", servicio_id: SRV }).success).toBe(true);
    expect(gastoSchema.safeParse({ ...base, servicio_id: SRV }).success).toBe(true);
    expect(gastoSchema.safeParse({ ...base, vehiculo_id: "", servicio_id: "" }).success).toBe(false);
  });
  it("un gasto general no se imputa a servicios y el id debe ser un uuid", () => {
    expect(gastoSchema.safeParse({ ...base, tipo_gasto: "general", vehiculo_id: "", servicio_id: SRV }).success).toBe(false);
    expect(gastoSchema.safeParse({ ...base, vehiculo_id: "", servicio_id: "no-uuid" }).success).toBe(false);
  });
});

describe("distribucionSchema", () => {
  it("el destino por defecto son los vehículos; entre servicios no hay reparto manual", () => {
    expect(distribucionSchema.parse({ criterio: "por_km", desde: "2026-11-01", hasta: "2026-11-30" }).destino).toBe("vehiculos");
    expect(distribucionSchema.safeParse({ destino: "servicios", criterio: "por_km", desde: "2026-11-01", hasta: "2026-11-30" }).success).toBe(true);
    expect(distribucionSchema.safeParse({ destino: "servicios", criterio: "manual", desde: "2026-11-01", hasta: "2026-11-30" }).success).toBe(false);
    expect(distribucionSchema.safeParse({ destino: "otro", criterio: "por_km", desde: "2026-11-01", hasta: "2026-11-30" }).success).toBe(false);
  });
  it("valida criterio y orden del período", () => {
    expect(distribucionSchema.safeParse({ criterio: "por_km", desde: "2026-11-01", hasta: "2026-11-30" }).success).toBe(true);
    expect(distribucionSchema.safeParse({ criterio: "por_km", desde: "2026-11-30", hasta: "2026-11-01" }).success).toBe(false);
    expect(distribucionSchema.safeParse({ criterio: "al_azar", desde: "2026-11-01", hasta: "2026-11-30" }).success).toBe(false);
  });
});

describe("lineasManuales", () => {
  it("toma solo campos imp_<uuid> con importe positivo y redondea a centavos", () => {
    const r = lineasManuales({ criterio: "manual", [`imp_${V1}`]: "100.456", [`imp_${V2}`]: "", "imp_no-uuid": "5", otro: "x", [`imp_${C}`]: "-3" });
    expect(r).toEqual([{ vehiculo_id: V1, importe: 100.46 }]);
  });
});

describe("gastoEdicionSchema", () => {
  const base = { descripcion: " Nafta de la semana ", proveedor_id: "", nro_comprobante: " A-0001-99 " };
  it("acepta lo descriptivo y normaliza vacíos", () => {
    expect(gastoEdicionSchema.parse(base)).toEqual({ descripcion: "Nafta de la semana", proveedor_id: null, nro_comprobante: "A-0001-99" });
  });
  it("no deja pasar nada de lo que decide a qué costo pertenece la plata", () => {
    const r = gastoEdicionSchema.parse({ ...base, tipo_gasto: "general", categoria_id: "11111111-1111-4111-8111-111111111111", fecha: "2020-01-01", importe: "1", vehiculo_id: "11111111-1111-4111-8111-111111111111", servicio_id: "11111111-1111-4111-8111-111111111111" });
    for (const k of ["tipo_gasto", "categoria_id", "fecha", "importe", "vehiculo_id", "servicio_id"]) expect(r).not.toHaveProperty(k);
  });
  it("rechaza una descripción vacía", () => {
    expect(gastoEdicionSchema.safeParse({ ...base, descripcion: "  " }).success).toBe(false);
  });
});
