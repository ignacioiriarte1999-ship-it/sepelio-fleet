"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { asignacionSchema, cerrarSchema, iniciarSchema, motivoSchema } from "./schemas";

const ESCRIBEN = ["admin", "operador"] as const;

export async function crearAsignacion(formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const p = asignacionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/asignaciones/nueva", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("asignaciones").insert({ ...p.data, estado: "programada" }).select("id").single();
  if (error) fallar("/asignaciones/nueva", mensajeDeError(error));
  revalidatePath("/asignaciones");
  exito(`/asignaciones/${data.id}`, "Asignación creada");
}

export async function iniciarAsignacion(id: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/asignaciones/${id}`;
  const p = iniciarSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { error } = await supabase.rpc("iniciar_asignacion", { p_request_id: randomUUID(), p_id: id, p_km: p.data.km });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath("/asignaciones");
  exito(ruta, "Asignación iniciada");
}

export async function cerrarAsignacion(id: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/asignaciones/${id}`;
  const p = cerrarSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  // Mensaje claro antes de ir a la base: el km de llegada no puede ser menor al de salida.
  const { data: act } = await supabase.from("asignaciones").select("km_inicio").eq("id", id).maybeSingle();
  const kmSalida = (act as { km_inicio: number | null } | null)?.km_inicio;
  if (kmSalida != null && p.data.km < kmSalida) fallar(ruta, `El km de llegada (${p.data.km.toLocaleString("es-AR")}) no puede ser menor al km de salida (${kmSalida.toLocaleString("es-AR")}).`);
  const { error } = await supabase.rpc("cerrar_asignacion", { p_request_id: randomUUID(), p_id: id, p_km_fin: p.data.km });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath("/asignaciones");
  exito(ruta, "Asignación cerrada");
}

export async function cancelarAsignacion(id: string) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/asignaciones/${id}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_asignacion", { p_request_id: randomUUID(), p_id: id });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath("/asignaciones");
  exito(ruta, "Asignación cancelada");
}

export async function anularAsignacion(id: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/asignaciones/${id}`;
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("asignaciones").update({ motivo_anulacion: p.data.motivo }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/asignaciones");
  exito("/asignaciones", "Asignación anulada (sus lecturas de odómetro también)");
}
