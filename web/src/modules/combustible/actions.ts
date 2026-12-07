"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivoSchema } from "./schemas";

export async function anularCarga(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/combustible", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("cargas_combustible").update({ motivo_anulacion: p.data.motivo }).eq("id", id).select("id");
  if (error) fallar("/combustible", mensajeDeError(error));
  if (!data?.length) fallar("/combustible", "No se pudo anular la carga.");
  revalidatePath("/combustible");
  exito("/combustible", "Carga anulada (su lectura de odómetro también)");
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
