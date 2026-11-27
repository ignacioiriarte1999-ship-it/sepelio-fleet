"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivoSchema, vehiculoEdicionSchema, vehiculoSchema } from "./schemas";

const ESCRITORES = ["admin", "operador"] as const;

export async function crearVehiculo(formData: FormData) {
  await exigirRol(...ESCRITORES);
  const p = vehiculoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/vehiculos/nuevo", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("vehiculos").insert(p.data).select("id").single();
  if (error) fallar("/vehiculos/nuevo", mensajeDeError(error));
  revalidatePath("/vehiculos");
  exito(`/vehiculos/${data.id}`, "Vehículo creado");
}

export async function actualizarVehiculo(id: string, formData: FormData) {
  await exigirRol(...ESCRITORES);
  const ruta = `/vehiculos/${id}`;
  const p = vehiculoEdicionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("vehiculos").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  // RLS responde 0 filas (sin error) si no hay permiso o el registro no existe/está anulado.
  if (!data?.length) fallar(ruta, "No se pudo actualizar (sin permiso, anulado o inexistente).");
  revalidatePath("/vehiculos");
  exito(ruta, "Cambios guardados");
}

export async function darDeBajaVehiculo(id: string, formData: FormData) {
  await exigirRol(...ESCRITORES);
  const ruta = `/vehiculos/${id}`;
  if (formData.get("confirmar") !== "si") fallar(ruta, "Marcá la confirmación: la baja es irreversible.");
  const supabase = await createClient();
  const hoy = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase.from("vehiculos").update({ estado: "baja", fecha_baja: hoy }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo dar de baja.");
  revalidatePath("/vehiculos");
  exito(ruta, "Vehículo dado de baja");
}

/** Anular = corregir un alta errónea. No borra: queda en el historial y en la auditoría. */
export async function anularVehiculo(id: string, formData: FormData) {
  await exigirRol(...ESCRITORES);
  const ruta = `/vehiculos/${id}`;
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("vehiculos").update({ motivo_anulacion: p.data.motivo }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/vehiculos");
  exito("/vehiculos", "Vehículo anulado");
}
