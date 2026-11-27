import { createClient } from "@/lib/supabase/server";

export interface GastoFila {
  id: string; tipo_gasto: "general" | "directo"; fecha: string; importe: number; descripcion: string; nro_comprobante: string | null;
  estado_aprobacion: "pendiente" | "aprobado" | "rechazado"; archivo_id: string | null; vehiculo_id: string | null; creado_por: string | null;
  categorias_gasto: { nombre: string } | null; vehiculos: { patente: string } | null; proveedores: { razon_social: string } | null;
}
const COLS = "id,tipo_gasto,fecha,importe,descripcion,nro_comprobante,estado_aprobacion,archivo_id,vehiculo_id,creado_por,categorias_gasto(nombre),vehiculos(patente),proveedores(razon_social)";

export async function listarGastos(filtro?: { estado?: string; tipo?: string }, limite = 100): Promise<GastoFila[]> {
  const supabase = await createClient();
  let q = supabase.from("gastos").select(COLS).is("anulado_at", null).order("fecha", { ascending: false }).limit(limite);
  if (filtro?.estado) q = q.eq("estado_aprobacion", filtro.estado);
  if (filtro?.tipo) q = q.eq("tipo_gasto", filtro.tipo);
  const { data } = await q;
  return (data ?? []) as unknown as GastoFila[];
}
export async function obtenerGasto(id: string): Promise<GastoFila | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("gastos").select(COLS).eq("id", id).is("anulado_at", null).maybeSingle();
  return (data as unknown as GastoFila | null) ?? null;
}
export interface DistribucionFila {
  id: string; criterio: string; periodo_desde: string; periodo_hasta: string; confirmada_at: string | null;
  distribucion_costo_items: { importe: number; porcentaje: number; vehiculo_id: string; vehiculos: { patente: string } | null }[];
}
export async function obtenerDistribucion(gastoId: string): Promise<DistribucionFila | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("distribuciones_costo")
    .select("id,criterio,periodo_desde,periodo_hasta,confirmada_at,distribucion_costo_items(importe,porcentaje,vehiculo_id,anulado_at,vehiculos(patente))")
    .eq("gasto_id", gastoId).is("anulado_at", null).maybeSingle();
  return (data as unknown as DistribucionFila | null) ?? null;
}
export async function listarCategorias() {
  const supabase = await createClient();
  const { data } = await supabase.from("categorias_gasto").select("id,nombre,tipo_default").eq("activo", true).is("anulado_at", null).order("nombre");
  return (data ?? []) as { id: string; nombre: string; tipo_default: "general" | "directo" }[];
}
