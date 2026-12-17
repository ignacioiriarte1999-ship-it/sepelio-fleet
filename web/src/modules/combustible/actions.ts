"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { anularRegistro } from "@/lib/anular";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cargaEdicionSchema } from "./schemas";

/** Corrige lo administrativo de una carga. El consumo en sí no viaja: ver cargaEdicionSchema. */
export async function actualizarCarga(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/combustible/${id}`;
  const p = cargaEdicionSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("cargas_combustible").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  // RLS devuelve 0 filas sin error cuando no hay permiso o la carga no existe o está anulada.
  if (!data?.length) fallar(ruta, "No se pudo guardar (sin permiso, anulada o inexistente).");
  revalidatePath("/combustible");
  revalidatePath(ruta);
  exito(ruta, "Cambios guardados");
}

export async function anularCarga(id: string, formData: FormData) {
  return anularRegistro({ tabla: "cargas_combustible", id, roles: ["admin", "operador"], formData,
    ruta: "/combustible", ok: "Carga anulada (su lectura de odómetro también)", sinEfecto: "No se pudo anular la carga." });
}

/** La carga marcada «revisar» está bien: se quita la marca (y la de su lectura de km). Lo controla la base. */
export async function marcarRevisada(id: string) {
  await exigirRol("admin", "operador");
  const supabase = await createClient();
  const { error } = await supabase.rpc("marcar_carga_revisada", { p_carga: id });
  if (error) fallar("/combustible", mensajeDeError(error));
  revalidatePath("/combustible");
  exito("/combustible", "Carga dada por revisada");
}
