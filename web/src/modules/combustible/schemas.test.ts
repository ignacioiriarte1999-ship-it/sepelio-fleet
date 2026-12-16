import { describe, expect, it } from "vitest";
import { cargaEdicionSchema, cargaSchema, unidad } from "./schemas";

const V = "11111111-1111-4111-8111-111111111111";
const base = { vehiculo_id: V, chofer_id: "", fecha_hora: "2026-11-20T10:30", litros: "40", importe_total: "52000", km: "12345", medio_pago: "", proveedor_id: "", nro_comprobante: " 0001-123 " };

describe("cargaSchema", () => {
  it("interpreta la fecha como hora argentina (UTC-3) y deriva el precio por litro", () => {
    const r = cargaSchema.parse(base);
    expect(r.fecha_hora).toBe("2026-11-20T13:30:00.000Z");
    expect(r.precio_litro).toBe(1300);
    expect(r).toMatchObject({ chofer_id: null, proveedor_id: null, medio_pago: null, tanque_lleno: false, nro_comprobante: "0001-123", km: 12345 });
  });
  it("el combustible es opcional (lo completa la base si el vehículo usa uno solo) y se valida", () => {
    expect(cargaSchema.parse(base).combustible).toBeNull();
    expect(cargaSchema.parse({ ...base, combustible: "gnc" }).combustible).toBe("gnc");
    expect(cargaSchema.safeParse({ ...base, combustible: "kerosene" }).success).toBe(false);
    expect([unidad("gnc"), unidad("nafta"), unidad(null)]).toEqual(["m³", "L", "L"]);
  });
  it("el checkbox marcado significa tanque lleno", () => {
    expect(cargaSchema.parse({ ...base, tanque_lleno: "on" }).tanque_lleno).toBe(true);
  });
  it("el precio derivado cumple la tolerancia de la base (≤ 1 % o $1) incluso con decimales", () => {
    const r = cargaSchema.parse({ ...base, litros: "37.35", importe_total: "48555.55" });
    expect(Math.abs(r.importe_total - r.litros * r.precio_litro)).toBeLessThanOrEqual(Math.max(1, r.importe_total * 0.01));
  });
  it("rechaza fecha futura, litros/importe/km inválidos y vehículo no uuid", () => {
    expect(cargaSchema.safeParse({ ...base, fecha_hora: "2999-01-01T10:00" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, litros: "0" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, importe_total: "-5" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, km: "10.5" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, km: "-1" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, vehiculo_id: "abc" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, fecha_hora: "20/11/2026 10:30" }).success).toBe(false);
  });
  it("no acepta un medio de pago desconocido ni un chofer_id que no sea uuid", () => {
    expect(cargaSchema.safeParse({ ...base, medio_pago: "bitcoin" }).success).toBe(false);
    expect(cargaSchema.safeParse({ ...base, chofer_id: "no-uuid" }).success).toBe(false);
  });
});

describe("campos numéricos vacíos (regresión: coerce convertía '' en 0)", () => {
  const f = (campo: string, valor: string) => cargaSchema.safeParse({ ...base, [campo]: valor }).success;
  it.each(["litros", "importe_total"])("rechaza %s vacío o con espacios", (campo) => {
    expect(f(campo, "")).toBe(false);
    expect(f(campo, "   ")).toBe(false);
  });
  it("rechaza texto no numérico", () => expect(f("km", "abc")).toBe(false));
  it("acepta km 0 explícito (vehículo nuevo)", () => expect(f("km", "0")).toBe(true));
});

// El kilometraje es el único numérico que puede faltar: si no se tiene, es mejor no registrar
// odómetro que inventar uno. Vacío no es 0 —0 es un vehículo nuevo, vacío es «no sé»—, así que
// tiene que llegar como null y no como un número.
describe("km opcional", () => {
  const km = (valor: string | undefined) => cargaSchema.safeParse({ ...base, km: valor });
  it.each(["", "   "])("acepta km vacío (%j) y lo deja en null", (valor) => {
    const r = km(valor);
    expect(r.success).toBe(true);
    expect(r.success && r.data.km).toBeNull();
  });
  it("acepta que el campo ni venga", () => {
    const { km: _, ...sinKm } = base;
    const r = cargaSchema.safeParse(sinKm);
    expect(r.success).toBe(true);
    expect(r.success && r.data.km).toBeNull();
  });
  it("vacío no es cero", () => expect(km("")).not.toMatchObject({ data: { km: 0 } }));
  it("opcional no es cualquier cosa: sigue rechazando negativo y decimal", () => {
    expect(km("-1").success).toBe(false);
    expect(km("10.5").success).toBe(false);
  });
});

describe("cargaEdicionSchema", () => {
  const base = { proveedor_id: "", medio_pago: "", nro_comprobante: " FC-1 " };
  it("acepta lo administrativo y normaliza vacíos", () => {
    expect(cargaEdicionSchema.parse(base)).toEqual({ proveedor_id: null, medio_pago: null, nro_comprobante: "FC-1", tanque_lleno: false });
  });
  it("el checkbox marcado significa tanque lleno", () => {
    expect(cargaEdicionSchema.parse({ ...base, tanque_lleno: "on" }).tanque_lleno).toBe(true);
  });
  it("no deja pasar el consumo en sí, que es lo que los informes ya contaron", () => {
    const r = cargaEdicionSchema.parse({ ...base, vehiculo_id: "11111111-1111-4111-8111-111111111111", chofer_id: "11111111-1111-4111-8111-111111111111", fecha_hora: "2020-01-01T10:00", litros: "1", precio_litro: "1", importe_total: "1", km: "999999", combustible: "gnc" });
    for (const k of ["vehiculo_id", "chofer_id", "fecha_hora", "litros", "precio_litro", "importe_total", "km", "combustible"])
      expect(r).not.toHaveProperty(k);
  });
  it("rechaza un medio de pago inventado", () => {
    expect(cargaEdicionSchema.safeParse({ ...base, medio_pago: "trueque" }).success).toBe(false);
  });
});
