import { type Listado, fila, filas, listado } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";
import type { EstadoServicio } from "@/types/database";

export interface ServicioFila {
  id: string; numero: string; tipo: string; estado: "programado" | "en_curso" | "finalizado" | "cancelado";
  inicio: string; fin: string | null; origen: string | null; destino: string | null; observaciones: string | null;
}
const COLS = "id,numero,tipo,estado,inicio,fin,origen,destino,observaciones";

export async function listarServicios(estado?: EstadoServicio, limite = 100): Promise<Listado<ServicioFila>> {
  const supabase = await createClient();
  let q = supabase.from("servicios_funebres").select(COLS, { count: "exact" }).is("anulado_at", null).order("inicio", { ascending: false }).limit(limite);
  if (estado) q = q.eq("estado", estado);
  return listado(await q, "los servicios");
}

/** Servicios que admiten asignaciones y gastos (programados o en curso), para los selectores. */
export async function listarServiciosActivos(): Promise<ServicioFila[]> {
  const supabase = await createClient();
  return filas(await supabase.from("servicios_funebres").select(COLS).is("anulado_at", null).in("estado", ["programado", "en_curso"]).order("inicio"), "los servicios");
}

export async function obtenerServicio(id: string): Promise<ServicioFila | null> {
  const supabase = await createClient();
  return fila(await supabase.from("servicios_funebres").select(COLS).eq("id", id).is("anulado_at", null).maybeSingle(), "el servicio");
}

export interface AsignacionServicio {
  id: string; estado: string; inicio: string; fin: string | null; km_inicio: number | null; km_fin: number | null;
  vehiculos: { patente: string } | null; choferes: { nombre: string; apellido: string } | null;
}
export async function asignacionesDeServicio(id: string): Promise<AsignacionServicio[]> {
  const supabase = await createClient();
  return filas(await supabase.from("asignaciones").select("id,estado,inicio,fin,km_inicio,km_fin,vehiculos(patente),choferes(nombre,apellido)")
    .eq("servicio_id", id).is("anulado_at", null).order("inicio"), "las asignaciones del servicio");
}

export interface CostoServicioFila { fecha: string; tipo: string; categoria: string; descripcion: string; importe: number; origen_id: string; enlace_id: string }
/** Costos del servicio (vista v_costos_servicio_detalle). Solo tiene sentido para admin/gerente. */
export async function costosDeServicio(id: string): Promise<CostoServicioFila[]> {
  const supabase = await createClient();
  const data = filas(await supabase.from("v_costos_servicio_detalle").select("fecha,tipo,categoria,descripcion,importe,origen_id,enlace_id").eq("servicio_id", id).order("fecha"), "los costos del servicio");
  return (data as Record<string, unknown>[]).map((r) => ({ fecha: String(r.fecha), tipo: String(r.tipo), categoria: String(r.categoria), descripcion: String(r.descripcion), importe: Number(r.importe), origen_id: String(r.origen_id), enlace_id: String(r.enlace_id) }));
}
