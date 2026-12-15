import { type Listado, filas, listado } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";

export interface CargaFila {
  id: string; fecha_hora: string; litros: number; importe_total: number; km: number; tanque_lleno: boolean;
  requiere_revision: boolean; motivo_revision: string | null; nro_comprobante: string | null; combustible: string;
  vehiculos: { patente: string } | null; choferes: { nombre: string; apellido: string } | null;
}

export async function listarCargas(limite = 100): Promise<Listado<CargaFila>> {
  const supabase = await createClient();
  return listado(await supabase.from("cargas_combustible")
    .select("id,fecha_hora,litros,importe_total,km,tanque_lleno,requiere_revision,motivo_revision,nro_comprobante,combustible,vehiculos(patente),choferes(nombre,apellido)", { count: "exact" })
    .is("anulado_at", null).order("fecha_hora", { ascending: false }).limit(limite), "las cargas de combustible");
}

export interface RendimientoFila {
  carga_id: string; fecha_hora: string; km_recorridos: number; litros: number; importe: number;
  km_por_litro: number | null; combustible_por_km: number | null; combustible: string;
}

export async function listarRendimiento(vehiculoId: string, limite = 6): Promise<RendimientoFila[]> {
  const supabase = await createClient();
  const data = filas(await supabase.from("v_rendimiento_combustible")
    .select("carga_id,fecha_hora,km_recorridos,litros,importe,km_por_litro,combustible_por_km,combustible")
    .eq("vehiculo_id", vehiculoId).order("fecha_hora", { ascending: false }).limit(limite), "el rendimiento de combustible");
  // La vista calcula km_recorridos, litros e importe con joins internos sobre columnas `not null`:
  // no pueden venir vacíos, pero Postgres marca como anulable toda columna que sale de una expresión.
  return data as RendimientoFila[];
}
