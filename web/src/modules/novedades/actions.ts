"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { anularRegistro } from "@/lib/anular";
import { exigirRol, obtenerMiChoferId } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cambioEstadoSchema, novedadEdicionSchema, novedadSchema } from "./schemas";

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

/** Corrige los datos de una novedad ya cargada. Lo inmutable no viaja: ver novedadEdicionSchema. */
export async function actualizarNovedad(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/novedades/${id}`;
  const p = novedadEdicionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("novedades").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  // RLS devuelve 0 filas sin error cuando no hay permiso o la novedad no existe o está anulada.
  if (!data?.length) fallar(ruta, "No se pudo guardar (sin permiso, anulada o inexistente).");
  revalidatePath("/novedades");
  revalidatePath(ruta);
  exito(ruta, "Cambios guardados");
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
  return anularRegistro({ tabla: "novedades", id, roles: ["admin", "operador"], formData,
    ruta: `/novedades/${id}`, destino: "/novedades", ok: "Novedad anulada" });
}
