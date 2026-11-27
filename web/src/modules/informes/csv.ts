import { aCsv, rangoMeses, type ColumnaCsv, type FilaFlota, type FilaServicio } from "@/lib/kpi";
import type { FilaDetalle } from "./queries";

export const COLUMNAS_FLOTA: ColumnaCsv<FilaFlota>[] = [
  { titulo: "Patente", valor: (f) => f.patente }, { titulo: "Km recorridos", valor: (f) => f.km_recorridos },
  { titulo: "Combustible ($)", valor: (f) => f.costo_combustible }, { titulo: "Mantenimiento ($)", valor: (f) => f.costo_mantenimiento },
  { titulo: "Gastos directos ($)", valor: (f) => f.costo_gasto_directo }, { titulo: "Gastos generales ($)", valor: (f) => f.costo_gasto_general },
  { titulo: "Costo total ($)", valor: (f) => f.costo_total }, { titulo: "Costo por km ($)", valor: (f) => f.costo_por_km },
  { titulo: "Km por litro", valor: (f) => f.km_por_litro }, { titulo: "Días vigente", valor: (f) => f.dias_vigente },
  { titulo: "Días en taller", valor: (f) => f.dias_en_taller }, { titulo: "Disponibilidad (%)", valor: (f) => f.disponibilidad_pct },
  { titulo: "Órdenes cerradas", valor: (f) => f.ordenes_cerradas }, { titulo: "Inmovilización media (días)", valor: (f) => f.dias_inmovilizacion_prom },
];

export const COLUMNAS_SERVICIOS: ColumnaCsv<FilaServicio>[] = [
  { titulo: "Número", valor: (f) => f.numero }, { titulo: "Tipo", valor: (f) => f.tipo }, { titulo: "Estado", valor: (f) => f.estado },
  { titulo: "Inicio", valor: (f) => f.inicio }, { titulo: "Horas", valor: (f) => f.horas }, { titulo: "Vehículos usados", valor: (f) => f.vehiculos_usados },
  { titulo: "Km recorridos", valor: (f) => f.km_recorridos }, { titulo: "Combustible ($)", valor: (f) => f.costo_combustible },
  { titulo: "Gastos directos ($)", valor: (f) => f.costo_gasto_directo }, { titulo: "Partes de gastos generales ($)", valor: (f) => f.costo_gasto_general },
  { titulo: "Costo total ($)", valor: (f) => f.costo_total }, { titulo: "Costo por km ($)", valor: (f) => f.costo_por_km },
];

export const columnasDetalle = (patentes: Record<string, string>): ColumnaCsv<FilaDetalle>[] => [
  { titulo: "Fecha", valor: (f) => f.fecha }, { titulo: "Patente", valor: (f) => patentes[f.vehiculo_id] ?? "" },
  { titulo: "Tipo", valor: (f) => f.tipo }, { titulo: "Concepto", valor: (f) => f.categoria },
  { titulo: "Descripción", valor: (f) => f.descripcion }, { titulo: "Importe ($)", valor: (f) => f.importe }, { titulo: "Id de origen", valor: (f) => f.origen_id },
];

/** Respuesta CSV lista para descargar: BOM UTF-8 (Excel respeta los acentos), sin caché. */
export function respuestaCsv(nombre: string, contenido: string): Response {
  return new Response("﻿" + contenido, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export { aCsv, rangoMeses };
