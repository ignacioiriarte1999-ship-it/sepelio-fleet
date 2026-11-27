"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { guardarArchivo } from "@/lib/archivos";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cierreSchema, itemSchema, ordenSchema, planSchema } from "./schemas";

const ESCRIBEN = ["admin", "operador"] as const;
const motivo = z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").max(300);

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
  await exigirRol(...ESCRIBEN);
  const ruta = `/mantenimiento/${ordenId}`;
  const m = motivo.safeParse(formData.get("motivo"));
  if (!m.success) fallar(ruta, primerError(m.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("orden_items").update({ motivo_anulacion: m.data }).eq("id", itemId).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular el ítem.");
  revalidatePath(ruta);
  exito(ruta, "Ítem anulado");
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
  await exigirRol(...ESCRIBEN);
  const ruta = `/mantenimiento/${ordenId}`;
  const m = motivo.safeParse(formData.get("motivo"));
  if (!m.success) fallar(ruta, primerError(m.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("ordenes_mantenimiento").update({ motivo_anulacion: m.data }).eq("id", ordenId).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/mantenimiento");
  exito("/mantenimiento", "Orden anulada (su lectura de odómetro también)");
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
  await exigirRol(...ESCRIBEN);
  const m = motivo.safeParse(formData.get("motivo"));
  if (!m.success) fallar("/mantenimiento/planes", primerError(m.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("planes_mantenimiento").update({ motivo_anulacion: m.data }).eq("id", planId).select("id");
  if (error) fallar("/mantenimiento/planes", mensajeDeError(error));
  if (!data?.length) fallar("/mantenimiento/planes", "No se pudo anular el plan.");
  revalidatePath("/mantenimiento/planes");
  exito("/mantenimiento/planes", "Plan anulado");
}

