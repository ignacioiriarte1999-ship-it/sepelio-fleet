import { describe, expect, it } from "vitest";
import { cambioEstadoSchema, novedadEdicionSchema, novedadSchema } from "./schemas";

const V = "11111111-1111-4111-8111-111111111111";
const base = { vehiculo_id: V, chofer_id: "", tipo: "falla", severidad: "media", fecha_hora: "2026-11-20T09:15", km: "", descripcion: "Ruido en frenos", monto: "", vencimiento_pago: "" };

describe("novedadSchema", () => {
  it("normaliza opcionales a null y la fecha a hora argentina", () => {
    expect(novedadSchema.parse(base)).toMatchObject({ chofer_id: null, km: null, monto: null, vencimiento_pago: null, fecha_hora: "2026-11-20T12:15:00.000Z" });
  });
  it("acepta monto y km informados", () => {
    expect(novedadSchema.parse({ ...base, tipo: "multa", monto: "85000.50", km: "5000" })).toMatchObject({ monto: 85000.5, km: 5000 });
  });
  it("rechaza fecha futura, monto negativo, km inválido y tipo desconocido", () => {
    expect(novedadSchema.safeParse({ ...base, fecha_hora: "2999-01-01T10:00" }).success).toBe(false);
    expect(novedadSchema.safeParse({ ...base, monto: "-1" }).success).toBe(false);
    expect(novedadSchema.safeParse({ ...base, km: "1.5" }).success).toBe(false);
    expect(novedadSchema.safeParse({ ...base, tipo: "robo" }).success).toBe(false);
  });
});

describe("cambioEstadoSchema", () => {
  it("resolver o cerrar exige resolución", () => {
    expect(cambioEstadoSchema.safeParse({ estado: "resuelta", resolucion: "" }).success).toBe(false);
    expect(cambioEstadoSchema.safeParse({ estado: "cerrada" }).success).toBe(false);
    expect(cambioEstadoSchema.safeParse({ estado: "resuelta", resolucion: "Reparado" }).success).toBe(true);
    expect(cambioEstadoSchema.safeParse({ estado: "en_proceso", resolucion: "" }).success).toBe(true);
    expect(cambioEstadoSchema.safeParse({ estado: "borrada" }).success).toBe(false);
  });
});

describe("novedadEdicionSchema", () => {
  const base = { tipo: "multa", severidad: "media", chofer_id: "", descripcion: " Mal estacionada ", monto: "", vencimiento_pago: "" };
  it("acepta lo mutable y normaliza vacíos", () => {
    expect(novedadEdicionSchema.parse(base)).toEqual({
      tipo: "multa", severidad: "media", chofer_id: null, descripcion: "Mal estacionada", monto: null, vencimiento_pago: null,
    });
  });
  it("no deja pasar lo que la base declara inmutable, ni el estado, que tiene su propio camino", () => {
    const r = novedadEdicionSchema.parse({ ...base, vehiculo_id: "11111111-1111-4111-8111-111111111111", km: "999999", fecha_hora: "2020-01-01T10:00", estado: "cerrada", resolucion: "listo" });
    for (const k of ["vehiculo_id", "km", "fecha_hora", "estado", "resolucion"]) expect(r).not.toHaveProperty(k);
  });
  it("rechaza una severidad inventada y un monto negativo", () => {
    expect(novedadEdicionSchema.safeParse({ ...base, severidad: "catastrofica" }).success).toBe(false);
    expect(novedadEdicionSchema.safeParse({ ...base, monto: "-1" }).success).toBe(false);
  });
});
