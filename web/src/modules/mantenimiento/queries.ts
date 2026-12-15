import { type Listado, fila, filas, listado } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";

export interface OrdenFila {
  id: string; vehiculo_id: string; tipo: "preventivo" | "correctivo"; estado: "abierta" | "en_taller" | "cerrada" | "cancelada";
  fecha_ingreso: string; fecha_egreso: string | null; km: number | null; descripcion: string;
  costo_mano_obra: number; costo_repuestos: number; total: number; proveedor_id: string | null; archivo_id: string | null;
  vehiculos: { patente: string } | null; proveedores: { razon_social: string } | null;
}
const COLS = "id,vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,km,descripcion,costo_mano_obra,costo_repuestos,total,proveedor_id,archivo_id,vehiculos(patente),proveedores(razon_social)";

export async function listarOrdenes(limite = 100): Promise<Listado<OrdenFila>> {
  const supabase = await createClient();
  const r = listado(await supabase.from("ordenes_mantenimiento").select(COLS, { count: "exact" }).is("anulado_at", null)
    .order("fecha_ingreso", { ascending: false }).limit(limite), "las órdenes de mantenimiento");
  // `total` se calcula como costo_mano_obra + costo_repuestos, ambas `not null`: nunca viene null,
  // pero la columna no está declarada `not null` y el generador no lo puede deducir.
  return { filas: r.filas as OrdenFila[], total: r.total };
}
export async function obtenerOrden(id: string): Promise<OrdenFila | null> {
  const supabase = await createClient();
  return fila(await supabase.from("ordenes_mantenimiento").select(COLS).eq("id", id).is("anulado_at", null).maybeSingle(), "la orden de mantenimiento") as OrdenFila | null; // ídem `total`: calculada sobre columnas `not null`.
}
export interface ItemFila { id: string; concepto: string; cantidad: number; precio_unitario: number; subtotal: number }
export async function listarItems(ordenId: string): Promise<ItemFila[]> {
  const supabase = await createClient();
  return filas(await supabase.from("orden_items").select("id,concepto,cantidad,precio_unitario,subtotal").eq("orden_id", ordenId).is("anulado_at", null).order("creado_at"), "los ítems de la orden") as ItemFila[];
}
export interface PlanFila { id: string; vehiculo_id: string | null; tipo_vehiculo: string | null; tarea: string; intervalo_km: number | null; intervalo_dias: number | null; activo: boolean; vehiculos: { patente: string } | null }
export async function listarPlanes(): Promise<PlanFila[]> {
  const supabase = await createClient();
  return filas(await supabase.from("planes_mantenimiento").select("id,vehiculo_id,tipo_vehiculo,tarea,intervalo_km,intervalo_dias,activo,vehiculos(patente)").is("anulado_at", null).order("tarea"), "los planes de mantenimiento");
}
