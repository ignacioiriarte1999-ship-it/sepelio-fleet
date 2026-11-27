"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  rol: z.enum(["admin", "gerente", "operador", "chofer", "consulta"], "Rol inválido"),
  activo: z.string().nullish().transform((v) => v === "on"),
});

/** Solo admin. La BD además impide dejar el sistema sin un admin activo. */
export async function actualizarUsuario(id: string, formData: FormData) {
  await exigirRol("admin");
  const ruta = "/configuracion/usuarios";
  if (!z.string().uuid().safeParse(id).success) fallar(ruta, "Identificador inválido");
  const p = schema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("perfiles").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar el usuario.");
  revalidatePath(ruta);
  exito(ruta, "Usuario actualizado");
}
