"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { anularRegistro } from "@/lib/anular";
import { exigirRol } from "@/lib/sesion";
import type { EstadoServicio } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { finalizarSchema, servicioEdicionSchema, servicioSchema } from "./schemas";

const ESCRIBEN = ["admin", "operador"] as const;

export async function crearServicio(formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const p = servicioSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/servicios/nuevo", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("servicios_funebres").insert(p.data).select("id").single();
  if (error) fallar("/servicios/nuevo", mensajeDeError(error));
  revalidatePath("/servicios");
  exito(`/servicios/${data.id}`, "Servicio creado");
}

export async function actualizarServicio(id: string, formData: FormData) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/servicios/${id}`;
  const p = servicioEdicionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("servicios_funebres").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar (sin permiso, cerrado o anulado).");
  revalidatePath("/servicios");
  exito(ruta, "Cambios guardados");
}

async function cambiarEstado(id: string, cambios: { estado: EstadoServicio; fin?: string }, desde: EstadoServicio[], mensaje: string) {
  await exigirRol(...ESCRIBEN);
  const ruta = `/servicios/${id}`;
  const supabase = await createClient();
  // Las transiciones válidas y las asignaciones en curso las controla la base de datos (trigger).
  const { data, error } = await supabase.from("servicios_funebres").update(cambios).eq("id", id).in("estado", desde).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo cambiar el estado (ya cambió, está anulado o no tenés permiso).");
  revalidatePath("/servicios");
  exito(ruta, mensaje);
}

export async function iniciarServicio(id: string) { await cambiarEstado(id, { estado: "en_curso" }, ["programado"], "Servicio en curso"); }

export async function finalizarServicio(id: string, formData: FormData) {
  const p = finalizarSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(`/servicios/${id}`, primerError(p.error));
  await cambiarEstado(id, { estado: "finalizado", fin: p.data.fin }, ["en_curso"], "Servicio finalizado");
}

export async function cancelarServicio(id: string, formData: FormData) {
  if (formData.get("confirmar") !== "si") fallar(`/servicios/${id}`, "Marcá la confirmación: cancelar libera los vehículos y choferes programados.");
  await cambiarEstado(id, { estado: "cancelado" }, ["programado", "en_curso"], "Servicio cancelado: se liberaron sus asignaciones programadas");
}

export async function anularServicio(id: string, formData: FormData) {
  return anularRegistro({ tabla: "servicios_funebres", id, roles: [...ESCRIBEN], formData,
    ruta: `/servicios/${id}`, destino: "/servicios", ok: "Servicio anulado" });
}
