"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol, obtenerMiChoferId } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cambioEstadoSchema, novedadSchema } from "./schemas";
import { z } from "zod";

export async function crearNovedad(formData: FormData) {
  const perfil = await exigirRol("admin", "operador", "chofer");
  const p = novedadSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/novedades/nueva", primerError(p.error));
  let choferId = p.data.chofer_id;
  if (perfil.rol === "chofer") {
    choferId = await obtenerMiChoferId();
    if (!choferId) fallar("/novedades/nueva", "Tu usuario no está vinculado a una ficha de chofer. Avisá a un administrador.");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("novedades").insert({ ...p.data, chofer_id: choferId, estado: "abierta" }).select("id").maybeSingle();
  if (error) fallar("/novedades/nueva", mensajeDeError(error));
  revalidatePath("/novedades");
  // Un chofer no puede releer lo que cargó si la asignación terminó; vuelve al listado.
  exito(data ? `/novedades/${data.id}` : "/novedades", "Novedad registrada");
}

export async function cambiarEstadoNovedad(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/novedades/${id}`;
  const p = cambioEstadoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("novedades").update({ estado: p.data.estado, resolucion: p.data.resolucion }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar la novedad.");
  revalidatePath("/novedades");
  exito(ruta, "Estado actualizado");
}

export async function anularNovedad(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/novedades/${id}`;
  const m = z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").safeParse(formData.get("motivo"));
  if (!m.success) fallar(ruta, primerError(m.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("novedades").update({ motivo_anulacion: m.data }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/novedades");
  exito("/novedades", "Novedad anulada");
}
