import { type Listado, fila, listado } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";
import type { EstadoAsignacion } from "@/types/database";

export interface AsignacionFila {
  id: string; vehiculo_id: string; chofer_id: string; tipo: string; estado: "programada" | "en_curso" | "cerrada" | "cancelada";
  inicio: string; fin: string | null; km_inicio: number | null; km_fin: number | null;
  referencia_servicio: string | null; observaciones: string | null; servicio_id: string | null; servicios_funebres: { numero: string } | null;
  vehiculos: { patente: string; km_actual: number } | null; choferes: { nombre: string; apellido: string } | null;
}

const COLS = "id,vehiculo_id,chofer_id,tipo,estado,inicio,fin,km_inicio,km_fin,referencia_servicio,observaciones,servicio_id,servicios_funebres(numero),vehiculos(patente,km_actual),choferes(nombre,apellido)";

export async function listarAsignaciones(estado?: EstadoAsignacion, limite = 100): Promise<Listado<AsignacionFila>> {
  const supabase = await createClient();
  let q = supabase.from("asignaciones").select(COLS, { count: "exact" }).is("anulado_at", null).order("inicio", { ascending: false }).limit(limite);
  if (estado) q = q.eq("estado", estado);
  return listado(await q, "las asignaciones");
}

export async function obtenerAsignacion(id: string): Promise<AsignacionFila | null> {
  const supabase = await createClient();
  return fila(await supabase.from("asignaciones").select(COLS).eq("id", id).is("anulado_at", null).maybeSingle(), "la asignación");
}
