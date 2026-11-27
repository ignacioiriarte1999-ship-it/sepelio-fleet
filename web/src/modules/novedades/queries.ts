import { createClient } from "@/lib/supabase/server";

export interface NovedadFila {
  id: string; vehiculo_id: string; chofer_id: string | null; tipo: string; severidad: "baja" | "media" | "alta" | "critica";
  estado: "abierta" | "en_proceso" | "resuelta" | "cerrada"; fecha_hora: string; km: number | null; descripcion: string;
  resolucion: string | null; monto: number | null; vencimiento_pago: string | null;
  vehiculos: { patente: string } | null; choferes: { nombre: string; apellido: string } | null;
}
const COLS = "id,vehiculo_id,chofer_id,tipo,severidad,estado,fecha_hora,km,descripcion,resolucion,monto,vencimiento_pago,vehiculos(patente),choferes(nombre,apellido)";

export async function listarNovedades(estado?: string, limite = 100): Promise<NovedadFila[]> {
  const supabase = await createClient();
  let q = supabase.from("novedades").select(COLS).is("anulado_at", null).order("fecha_hora", { ascending: false }).limit(limite);
  if (estado) q = q.eq("estado", estado);
  const { data } = await q;
  return (data ?? []) as unknown as NovedadFila[];
}
export async function obtenerNovedad(id: string): Promise<NovedadFila | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("novedades").select(COLS).eq("id", id).is("anulado_at", null).maybeSingle();
  return (data as unknown as NovedadFila | null) ?? null;
}
export async function historialNovedad(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("novedad_historial").select("id,estado_anterior,estado_nuevo,creado_at").eq("novedad_id", id).is("anulado_at", null).order("creado_at");
  return (data ?? []) as { id: string; estado_anterior: string | null; estado_nuevo: string; creado_at: string }[];
}
