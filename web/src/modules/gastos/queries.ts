import { type Listado, fila, filas, listado } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";
import type { EstadoAprobacion, TipoGasto } from "@/types/database";

export interface GastoFila {
  id: string; tipo_gasto: "general" | "directo"; fecha: string; importe: number; descripcion: string; nro_comprobante: string | null; proveedor_id: string | null;
  estado_aprobacion: "pendiente" | "aprobado" | "rechazado"; archivo_id: string | null; vehiculo_id: string | null; servicio_id: string | null; creado_por: string | null;
  categorias_gasto: { nombre: string } | null; vehiculos: { patente: string } | null; servicios_funebres: { numero: string } | null; proveedores: { razon_social: string } | null;
}
const COLS = "id,tipo_gasto,fecha,importe,descripcion,nro_comprobante,proveedor_id,estado_aprobacion,archivo_id,vehiculo_id,servicio_id,creado_por,categorias_gasto(nombre),vehiculos(patente),servicios_funebres(numero),proveedores(razon_social)";

export async function listarGastos(filtro?: { estado?: EstadoAprobacion; tipo?: TipoGasto }, limite = 100): Promise<Listado<GastoFila>> {
  const supabase = await createClient();
  let q = supabase.from("gastos").select(COLS, { count: "exact" }).is("anulado_at", null).order("fecha", { ascending: false }).limit(limite);
  if (filtro?.estado) q = q.eq("estado_aprobacion", filtro.estado);
  if (filtro?.tipo) q = q.eq("tipo_gasto", filtro.tipo);
  return listado(await q, "los gastos");
}
export async function obtenerGasto(id: string): Promise<GastoFila | null> {
  const supabase = await createClient();
  return fila(await supabase.from("gastos").select(COLS).eq("id", id).is("anulado_at", null).maybeSingle(), "el gasto");
}
export interface DistribucionFila {
  id: string; criterio: string; periodo_desde: string; periodo_hasta: string; confirmada_at: string | null;
  destino: "vehiculos" | "servicios";
  distribucion_costo_items: { importe: number; porcentaje: number; vehiculo_id: string | null; servicio_id: string | null; vehiculos: { patente: string } | null; servicios_funebres: { numero: string } | null }[];
}
export async function obtenerDistribucion(gastoId: string): Promise<DistribucionFila | null> {
  const supabase = await createClient();
  const r = await supabase.from("distribuciones_costo")
    .select("id,criterio,destino,periodo_desde,periodo_hasta,confirmada_at,distribucion_costo_items(importe,porcentaje,vehiculo_id,servicio_id,anulado_at,vehiculos(patente),servicios_funebres(numero))")
    .eq("gasto_id", gastoId).is("anulado_at", null).maybeSingle();
  const data = fila(r, "la distribución del gasto");
  // `destino` es texto con `check (destino in ('vehiculos', 'servicios'))`: el generador solo lee enums,
  // así que acá el tipo de la aplicación es más preciso que el suyo.
  return data as DistribucionFila | null;
}
export async function listarCategorias() {
  const supabase = await createClient();
  return filas(await supabase.from("categorias_gasto").select("id,nombre,tipo_default").eq("activo", true).is("anulado_at", null).order("nombre"), "las categorías de gasto");
}
