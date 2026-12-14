"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError } from "@/lib/acciones";
import { anularRegistro } from "@/lib/anular";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";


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
