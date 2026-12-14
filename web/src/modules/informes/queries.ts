import { fila, filas } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";
import type { FilaFlota, FilaServicio } from "@/lib/kpi";

type Bruto = Record<string, unknown>;
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Informe de flota por vehículo (SQL `informe_flota`: solo admin/gerente). Los numeric llegan como número. */
export async function informeFlota(desde: string, hasta: string): Promise<{ filas: FilaFlota[]; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("informe_flota", { p_desde: desde, p_hasta: hasta });
  if (error) return { filas: [], error: error.message };
  const filas = ((data ?? []) as Bruto[]).map((r): FilaFlota => ({
    vehiculo_id: String(r.vehiculo_id), patente: String(r.patente), km_recorridos: Number(r.km_recorridos), km_medidos: n(r.km_medidos), litros_medidos: n(r.litros_medidos),
    km_por_litro: n(r.km_por_litro), costo_combustible: Number(r.costo_combustible), costo_mantenimiento: Number(r.costo_mantenimiento),
    costo_gasto_directo: Number(r.costo_gasto_directo), costo_gasto_general: Number(r.costo_gasto_general), costo_total: Number(r.costo_total),
    costo_por_km: n(r.costo_por_km), dias_vigente: Number(r.dias_vigente ?? 0), dias_en_taller: Number(r.dias_en_taller ?? 0),
    disponibilidad_pct: n(r.disponibilidad_pct), ordenes_cerradas: Number(r.ordenes_cerradas), dias_inmovilizacion_prom: n(r.dias_inmovilizacion_prom),
  }));
  return { filas, error: null };
}

export interface ResumenOperativo {
  vehiculos_activos: number; vehiculos_en_taller: number; vehiculos_fuera_servicio: number; ordenes_abiertas: number;
  docs_vencidos: number; docs_por_vencer: number; licencias_vencidas: number; licencias_por_vencer: number;
  novedades_abiertas: number; novedades_criticas: number; gastos_pendientes: number; lecturas_a_revisar: number; cargas_a_revisar: number;
  servicios_hoy: number; servicios_proximos: number;
}
export async function resumenOperativo(): Promise<ResumenOperativo | null> {
  const supabase = await createClient();
  const data = fila(await supabase.rpc("resumen_operativo"), "el resumen operativo");
  const r = (Array.isArray(data) ? data[0] : data) as Record<string, number> | undefined;
  return r ? (Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)])) as unknown as ResumenOperativo) : null;
}

export async function cumplimientoPreventivo(desde: string, hasta: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cumplimiento_preventivo", { p_desde: desde, p_hasta: hasta });
  const r = (Array.isArray(data) ? data[0] : data) as { a_tiempo: number; vencidos: number; cumplimiento_pct: number | null } | undefined;
  return error || !r ? null : { a_tiempo: Number(r.a_tiempo), vencidos: Number(r.vencidos), pct: n(r.cumplimiento_pct) };
}

export interface FilaChofer { chofer_id: string; chofer: string; multas: number; siniestros: number; incidentes: number; monto_total: number }
export async function novedadesPorChofer(desde: string, hasta: string): Promise<{ filas: FilaChofer[]; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("novedades_por_chofer", { p_desde: desde, p_hasta: hasta });
  if (error) return { filas: [], error: error.message };
  return { filas: ((data ?? []) as Bruto[]).map((r) => ({ chofer_id: String(r.chofer_id), chofer: String(r.chofer), multas: Number(r.multas), siniestros: Number(r.siniestros), incidentes: Number(r.incidentes), monto_total: Number(r.monto_total) })), error: null };
}

export interface FilaDetalle { fecha: string; vehiculo_id: string; tipo: string; categoria: string; descripcion: string; importe: number; origen_id: string; enlace_id: string }
export const TIPOS_COSTO = ["combustible", "mantenimiento", "gasto_directo", "gasto_general"] as const;

/** Cada importe que compone una cifra del informe, con su registro de origen. Mismo período mensual que `informe_flota`. */
export async function detalleCostos(f: { desde: string; hasta: string; vehiculoId?: string | null; tipo?: string | null }): Promise<FilaDetalle[]> {
  const supabase = await createClient();
  let q = supabase.from("v_costos_detalle").select("fecha,vehiculo_id,tipo,categoria,descripcion,importe,origen_id,enlace_id")
    .gte("periodo", f.desde).lte("periodo", f.hasta).order("fecha", { ascending: true }).order("origen_id").limit(5000);
  if (f.vehiculoId) q = q.eq("vehiculo_id", f.vehiculoId);
  if (f.tipo) q = q.eq("tipo", f.tipo);
  const data = filas(await q, "el detalle de costos");
  return (data as Bruto[]).map((r) => ({ fecha: String(r.fecha), vehiculo_id: String(r.vehiculo_id), tipo: String(r.tipo), categoria: String(r.categoria), descripcion: String(r.descripcion), importe: Number(r.importe), origen_id: String(r.origen_id), enlace_id: String(r.enlace_id) }));
}

export async function patentesPorId(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!ids.length) return out;
  const supabase = await createClient();
  const data = filas(await supabase.from("vehiculos").select("id,patente").in("id", [...new Set(ids)]), "las patentes de los vehículos");
  for (const v of data as { id: string; patente: string }[]) out[v.id] = v.patente;
  return out;
}

/** Informe de costo por servicio (SQL `informe_servicios`: solo admin/gerente). Período: servicios cuyo inicio cae en los meses. */
export async function informeServicios(desde: string, hasta: string): Promise<{ filas: FilaServicio[]; error: string | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("informe_servicios", { p_desde: desde, p_hasta: hasta });
  if (error) return { filas: [], error: error.message };
  const filas = ((data ?? []) as Bruto[]).map((r): FilaServicio => ({
    servicio_id: String(r.servicio_id), numero: String(r.numero), tipo: String(r.tipo), estado: String(r.estado), inicio: String(r.inicio), fin: r.fin ? String(r.fin) : null,
    horas: n(r.horas), vehiculos_usados: Number(r.vehiculos_usados), km_recorridos: Number(r.km_recorridos), costo_combustible: Number(r.costo_combustible),
    costo_gasto_directo: Number(r.costo_gasto_directo), costo_gasto_general: Number(r.costo_gasto_general), costo_total: Number(r.costo_total), costo_por_km: n(r.costo_por_km),
  }));
  return { filas, error: null };
}
