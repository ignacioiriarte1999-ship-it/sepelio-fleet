import { describe, expect, it } from "vitest";
import { datosVehiculo, motivoSchema, nombreCombustibles, vehiculoEdicionSchema, vehiculoSchema, vtvSchema } from "./schemas";

const base = { patente: " ab123cd ", tipo: "funebre", marca: "Ford", modelo: "Transit", anio: "2020", vin: "", nro_motor: "", combustibles: ["gasoil"], capacidad_tanque_l: "80" };

describe("vehiculoSchema", () => {
  it("normaliza patente a mayúsculas y vacíos a null", () => {
    const r = vehiculoSchema.parse(base);
    expect(r).toMatchObject({ patente: "AB123CD", anio: 2020, vin: null, capacidad_tanque_l: 80 });
  });
  it("rechaza patente, año y tanque inválidos", () => {
    expect(vehiculoSchema.safeParse({ ...base, patente: "XX-1" }).success).toBe(false);
    expect(vehiculoSchema.safeParse({ ...base, anio: "1800" }).success).toBe(false);
    expect(vehiculoSchema.safeParse({ ...base, anio: "20.5" }).success).toBe(false);
    expect(vehiculoSchema.safeParse({ ...base, capacidad_tanque_l: "0" }).success).toBe(false);
    expect(vehiculoSchema.safeParse({ ...base, tipo: "moto" }).success).toBe(false);
  });
  it("en edición no permite pasar a baja ni a taller (circuitos propios)", () => {
    expect(vehiculoEdicionSchema.safeParse({ ...base, estado: "baja" }).success).toBe(false);
    expect(vehiculoEdicionSchema.safeParse({ ...base, estado: "en_taller" }).success).toBe(false);
    expect(vehiculoEdicionSchema.safeParse({ ...base, estado: "fuera_de_servicio" }).success).toBe(true);
  });
  it("acepta varios combustibles, sin repetir y en orden fijo; exige al menos uno", () => {
    expect(vehiculoSchema.parse({ ...base, combustibles: ["gnc", "nafta", "gnc"], capacidad_gnc_m3: "15" }).combustibles).toEqual(["nafta", "gnc"]);
    expect(vehiculoSchema.safeParse({ ...base, combustibles: [] }).error?.issues[0]?.message).toBe("Marcá al menos un combustible");
    expect(vehiculoSchema.safeParse({ ...base, combustibles: ["kerosene"] }).success).toBe(false);
  });
  it("datosVehiculo junta todas las casillas marcadas", () => {
    const f = new FormData(); f.set("patente", "AB123CD"); f.append("combustibles", "nafta"); f.append("combustibles", "gnc");
    expect(datosVehiculo(f)).toMatchObject({ patente: "AB123CD", combustibles: ["nafta", "gnc"] });
    expect(nombreCombustibles(["nafta", "gnc"])).toBe("Nafta + GNC");
  });
  it("no deja que el formulario inyecte km_actual", () => {
    const r = vehiculoSchema.parse({ ...base, km_actual: "999999" });
    expect("km_actual" in r).toBe(false);
  });
});

describe("motivoSchema", () => {
  it("exige al menos 5 caracteres reales", () => {
    expect(motivoSchema.safeParse({ motivo: "  ab  " }).success).toBe(false);
    expect(motivoSchema.safeParse({ motivo: "Alta duplicada" }).success).toBe(true);
  });
});

describe("capacidad del tanque vacía", () => {
  it("se rechaza en lugar de convertirse en 0", () => {
    expect(vehiculoSchema.safeParse({ ...base, capacidad_tanque_l: "" }).success).toBe(false);
    expect(vehiculoSchema.safeParse({ ...base, capacidad_tanque_l: "abc" }).success).toBe(false);
  });
});

describe("capacidades por combustible", () => {
  it("nafta + GNC exige las dos: litros y m³", () => {
    const dual = { ...base, combustibles: ["nafta", "gnc"] };
    expect(vehiculoSchema.safeParse(dual).error?.issues[0]?.message).toBe("Indicá la capacidad de GNC (m³)");
    expect(vehiculoSchema.parse({ ...dual, capacidad_gnc_m3: "15" })).toMatchObject({ capacidad_tanque_l: 80, capacidad_gnc_m3: 15 });
  });
  it("solo GNC no pide litros, y descarta la capacidad del combustible que no usa", () => {
    const r = vehiculoSchema.parse({ ...base, combustibles: ["gnc"], capacidad_tanque_l: "", capacidad_gnc_m3: "12,5".replace(",", ".") });
    expect(r).toMatchObject({ capacidad_tanque_l: null, capacidad_gnc_m3: 12.5 });
    expect(vehiculoSchema.parse({ ...base, capacidad_gnc_m3: "15" }).capacidad_gnc_m3).toBeNull();
  });
  it("en la edición se aplica la misma regla", () => {
    expect(vehiculoEdicionSchema.safeParse({ ...base, estado: "activo", combustibles: ["nafta"], capacidad_tanque_l: "" }).error?.issues[0]?.message)
      .toBe("Indicá la capacidad del tanque de nafta o gasoil (litros)");
  });
});

describe("vtvSchema", () => {
  it("acepta vacío o una fecha válida (también vencida: así salta el aviso)", () => {
    expect(vtvSchema.parse("")).toBeNull();
    expect(vtvSchema.parse(null)).toBeNull();
    expect(vtvSchema.parse("2027-03-15")).toBe("2027-03-15");
    expect(vtvSchema.parse("2025-01-10")).toBe("2025-01-10");
  });
  it("rechaza fechas mal escritas o fuera de rango", () => {
    expect(vtvSchema.safeParse("15/03/2027").success).toBe(false);
    expect(vtvSchema.safeParse("0202-03-15").success).toBe(false);
  });
});

describe("kmInicialSchema", () => {
  it("acepta vacío, enteros válidos y rechaza negativos o decimales", async () => {
    const { kmInicialSchema } = await import("./schemas");
    expect(kmInicialSchema.parse("")).toBeNull();
    expect(kmInicialSchema.parse(null)).toBeNull();
    expect(kmInicialSchema.parse("84210")).toBe(84210);
    expect(kmInicialSchema.safeParse("-1").success).toBe(false);
    expect(kmInicialSchema.safeParse("10.5").success).toBe(false);
  });
});
