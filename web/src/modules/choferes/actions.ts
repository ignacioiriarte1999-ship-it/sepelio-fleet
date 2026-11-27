"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivoSchema } from "@/modules/vehiculos/schemas";
import { choferEdicionSchema, choferSchema, datosPersonalesSchema } from "./schemas";

export async function crearChofer(formData: FormData) {
  await exigirRol("admin", "operador");
  const p = choferSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/choferes/nuevo", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("choferes").insert(p.data).select("id").single();
  if (error) fallar("/choferes/nuevo", mensajeDeError(error));
  revalidatePath("/choferes");
  exito(`/choferes/${data.id}`, "Chofer creado");
}

export async function actualizarChofer(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/choferes/${id}`;
  const p = choferEdicionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("choferes").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar.");
  revalidatePath("/choferes");
  exito(ruta, "Cambios guardados");
}

/** Datos personales (Ley 25.326): solo admin escribe; RLS lo refuerza. */
export async function guardarDatosPersonales(choferId: string, formData: FormData) {
  await exigirRol("admin");
  const ruta = `/choferes/${choferId}`;
  const p = datosPersonalesSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data: existente } = await supabase.from("choferes_datos_personales").select("id").eq("chofer_id", choferId).is("anulado_at", null).maybeSingle();
  const id = (existente as { id: string } | null)?.id;
  const { error } = id
    ? await supabase.from("choferes_datos_personales").update(p.data).eq("id", id)
    : await supabase.from("choferes_datos_personales").insert({ ...p.data, chofer_id: choferId });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "Datos personales guardados");
}

export async function vincularUsuario(choferId: string, formData: FormData) {
  await exigirRol("admin");
  const ruta = `/choferes/${choferId}`;
  const valor = String(formData.get("perfil_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.from("choferes").update({ perfil_id: valor === "" ? null : valor }).eq("id", choferId);
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "Vínculo actualizado");
}

export async function anularChofer(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/choferes/${id}`;
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("choferes").update({ motivo_anulacion: p.data.motivo }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/choferes");
  exito("/choferes", "Chofer anulado");
}
