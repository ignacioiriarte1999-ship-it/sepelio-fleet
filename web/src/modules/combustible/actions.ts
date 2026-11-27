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
