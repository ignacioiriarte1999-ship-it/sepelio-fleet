"use server";
import { revalidatePath } from "next/cache";
import { guardarArchivo } from "@/lib/archivos";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { anularRegistro } from "@/lib/anular";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivo } from "@/lib/validacion";
import { cierreSchema, itemSchema, ordenEdicionSchema, ordenSchema, planSchema } from "./schemas";

const ESCRIBEN = ["admin", "operador"] as const;

export async function crearOrden(formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const p = ordenSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/mantenimiento/nueva", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("ordenes_mantenimiento").insert({ ...p.data, estado: "abierta" }).select("id").single();
  if (error) fallar("/mantenimiento/nueva", mensajeDeError(error));
  revalidatePath("/mantenimiento");
  exito(`/mantenimiento/${data.id}`, "Orden abierta: el vehículo pasó a taller");
}

/** Corrige los datos de una orden ya cargada. Lo inmutable no viaja: ver ordenEdicionSchema. */
export async function actualizarOrden(id: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/mantenimiento/${id}`;
  const p = ordenEdicionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("ordenes_mantenimiento").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  // RLS devuelve 0 filas sin error cuando no hay permiso o la orden no existe o está anulada.
  if (!data?.length) fallar(ruta, "No se pudo guardar (sin permiso, anulada o inexistente).");
  revalidatePath("/mantenimiento");
  revalidatePath(ruta);
  exito(ruta, "Cambios guardados");
}

export async function agregarItem(ordenId: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/mantenimiento/${ordenId}`;
  const p = itemSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { error } = await supabase.from("orden_items").insert({ orden_id: ordenId, ...p.data });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "Ítem agregado");
}

export async function anularItem(ordenId: string, itemId: string, formData: FormData) {
  return anularRegistro({ tabla: "orden_items", id: itemId, roles: [...ESCRIBEN], formData,
    ruta: `/mantenimiento/${ordenId}`, ok: "Ítem anulado", sinEfecto: "No se pudo anular el ítem." });
}

/** Cierra la orden: fija egreso y costos finales; el vehículo vuelve a servicio si no tiene otra orden abierta. */
export async function cerrarOrden(ordenId: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/mantenimiento/${ordenId}`;
  const p = cierreSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();

  const archivo = formData.get("comprobante");
  let archivoId: string | undefined;
  if (archivo instanceof File && archivo.size > 0) {
    const r = await guardarArchivo(supabase, { bucket: "comprobantes", carpeta: "mantenimiento", entidadId: ordenId, archivo });
    if ("error" in r) fallar(ruta, r.error);
    archivoId = r.id;
  }
  const { data, error } = await supabase.from("ordenes_mantenimiento")
    .update({ estado: "cerrada", fecha_egreso: p.data.fecha_egreso, costo_mano_obra: p.data.costo_mano_obra, costo_repuestos: p.data.costo_repuestos, ...(archivoId ? { archivo_id: archivoId } : {}) })
    .eq("id", ordenId).in("estado", ["abierta", "en_taller"]).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo cerrar (ya cerrada, anulada o sin permiso).");
  revalidatePath("/mantenimiento");
  exito(ruta, "Orden cerrada");
}

export async function cancelarOrden(ordenId: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/mantenimiento/${ordenId}`;
  const m = motivo.safeParse(formData.get("motivo"));
  if (!m.success) fallar(ruta, primerError(m.error));
  const supabase = await createClient();
  // El motivo queda en la descripción de la orden (y el cambio de estado en la auditoría).
  const { data: actual } = await supabase.from("ordenes_mantenimiento").select("descripcion").eq("id", ordenId).maybeSingle();
  const desc = (actual as { descripcion: string } | null)?.descripcion ?? "";
  const { data, error } = await supabase.from("ordenes_mantenimiento")
    .update({ estado: "cancelada", descripcion: `${desc} [Cancelada: ${m.data}]`.slice(0, 500) })
    .eq("id", ordenId).in("estado", ["abierta", "en_taller"]).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "Solo se cancela una orden abierta.");
  revalidatePath("/mantenimiento");
  exito(ruta, "Orden cancelada");
}

export async function anularOrden(ordenId: string, formData: FormData) {
  return anularRegistro({ tabla: "ordenes_mantenimiento", id: ordenId, roles: [...ESCRIBEN], formData,
    ruta: `/mantenimiento/${ordenId}`, destino: "/mantenimiento", ok: "Orden anulada (su lectura de odómetro también)" });
}

export async function crearPlan(formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const p = planSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/mantenimiento/planes", primerError(p.error));
  const supabase = await createClient();
  const { error } = await supabase.from("planes_mantenimiento").insert(p.data);
  if (error) fallar("/mantenimiento/planes", mensajeDeError(error));
  revalidatePath("/mantenimiento/planes");
  exito("/mantenimiento/planes", "Plan creado");
}

export async function anularPlan(planId: string, formData: FormData) {
  return anularRegistro({ tabla: "planes_mantenimiento", id: planId, roles: [...ESCRIBEN], formData,
    ruta: "/mantenimiento/planes", ok: "Plan anulado", sinEfecto: "No se pudo anular el plan." });
}

