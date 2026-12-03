import { describe, expect, it } from "vitest";
import { coincide, filtrarCargas, filtrarGastos, filtrarOrdenes, filtrarServicios, filtrarVehiculos, normalizar, texto } from "./filtros";

const v = (patente: string, marca: string, modelo: string, estado = "activo", tipo = "funebre") => ({ patente, marca, modelo, estado, tipo });
const flota = [v("AB123CD", "Toyota", "Hilux"), v("AC456EF", "Mercedes", "Sprinter", "en_taller", "traslado"), v("AD789GH", "Ford", "Transit", "baja")];

describe("búsqueda", () => {
  it("ignora tildes y mayúsculas", () => {
    expect(normalizar("  Córdoba ")).toBe("cordoba");
    expect(coincide(["Pérez, Ángel"], "perez angel")).toBe(true);
  });
  it("exige todas las palabras, en cualquier campo", () => {
    expect(coincide(["AB123CD", "Toyota", "Hilux"], "hilux toyota")).toBe(true);
    expect(coincide(["AB123CD", "Toyota", "Hilux"], "hilux ford")).toBe(false);
  });
  it("sin búsqueda coincide todo", () => expect(coincide(["x"], "  ")).toBe(true));
  it("texto() toma el primer valor y recorta", () => {
    expect(texto(["a", "b"])).toBe("a");
    expect(texto(undefined)).toBe("");
    expect(texto("x".repeat(200))).toHaveLength(80);
  });
});

describe("filtrarVehiculos", () => {
  it("por texto, estado y tipo, combinados", () => {
    expect(filtrarVehiculos(flota, { q: "ac4" }).map((x) => x.patente)).toEqual(["AC456EF"]);
    expect(filtrarVehiculos(flota, { estado: "baja" }).map((x) => x.patente)).toEqual(["AD789GH"]);
    expect(filtrarVehiculos(flota, { tipo: "traslado", estado: "en_taller" })).toHaveLength(1);
    expect(filtrarVehiculos(flota, { tipo: "traslado", estado: "baja" })).toHaveLength(0);
    expect(filtrarVehiculos(flota, {})).toHaveLength(3);
  });
});

describe("filtrarCargas", () => {
  const c = (patente: string, apellido: string, requiere_revision = false) => ({ requiere_revision, nro_comprobante: null, vehiculos: { patente }, choferes: { nombre: "Juan", apellido } });
  const cargas = [c("AB123CD", "Gómez"), c("AC456EF", "López", true), { ...c("AD789GH", "Ruiz"), choferes: null }];
  it("busca por patente o chofer y filtra las que hay que revisar", () => {
    expect(filtrarCargas(cargas, { q: "gomez" })).toHaveLength(1);
    expect(filtrarCargas(cargas, { q: "juan" })).toHaveLength(2);
    expect(filtrarCargas(cargas, { revision: true }).map((x) => x.vehiculos?.patente)).toEqual(["AC456EF"]);
  });
});

describe("gastos, servicios y órdenes", () => {
  it("gastos: busca en descripción, categoría, patente, servicio y proveedor", () => {
    const g = { descripcion: "Seguro anual", nro_comprobante: "0001-23", categorias_gasto: { nombre: "Seguros" }, vehiculos: { patente: "AB123CD" }, servicios_funebres: null, proveedores: { razon_social: "La Segunda" } };
    expect(filtrarGastos([g], "segunda")).toHaveLength(1);
    expect(filtrarGastos([g], "ab123")).toHaveLength(1);
    expect(filtrarGastos([g], "nafta")).toHaveLength(0);
  });
  it("servicios: busca por número, origen o destino", () => {
    const s = { numero: "SRV-2026-0007", origen: "Córdoba", destino: "Villa María", observaciones: null };
    expect(filtrarServicios([s], "villa maria")).toHaveLength(1);
    expect(filtrarServicios([s], "0007")).toHaveLength(1);
    expect(filtrarServicios([s], "rosario")).toHaveLength(0);
  });
  it("órdenes: texto + estado + tipo", () => {
    const o = { estado: "abierta", tipo: "preventivo", descripcion: "Cambio de aceite", vehiculos: { patente: "AC456EF" }, proveedores: null };
    expect(filtrarOrdenes([o], { q: "aceite", estado: "abierta" })).toHaveLength(1);
    expect(filtrarOrdenes([o], { tipo: "correctivo" })).toHaveLength(0);
  });
});
