import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivo as motivoValido } from "@/lib/validacion";
import type { RolUsuario } from "@/types/database";

export interface Anulacion {
  /** Tabla y fila que se anulan. */
  tabla: string;
  id: string;
  /** Quiénes pueden anular en la aplicación; la autoridad final es RLS. */
  roles: RolUsuario[];
  formData: FormData;
  /** A dónde volver con el mensaje si algo falla. */
  ruta: string;
  /** A dónde ir al salir bien, y qué pantalla refrescar. Por defecto, `ruta`. */
  destino?: string;
  /** Qué decir al salir bien. */
  ok: string;
  /** Qué decir cuando no se tocó ninguna fila: sin permiso, inexistente o ya anulada. */
  sinEfecto?: string;
  /** Condiciones extra sobre la fila, por ejemplo anular solo lecturas manuales. */
  condiciones?: Record<string, string>;
}

/**
 * Anular = corregir algo cargado por error. No borra nada: el registro queda en el historial y en la
 * auditoría, y la base lo vuelve inmutable. Sin permiso, RLS devuelve 0 filas **sin error**, así que
 * la respuesta vacía se informa con `sinEfecto` en vez de darse por buena.
 */
export async function anularRegistro(a: Anulacion): Promise<never> {
  await exigirRol(...a.roles);
  const m = motivoValido.safeParse(a.formData.get("motivo"));
  if (!m.success) fallar(a.ruta, primerError(m.error));
  const supabase = await createClient();
  let q = supabase.from(a.tabla).update({ motivo_anulacion: m.data }).eq("id", a.id);
  for (const [columna, valor] of Object.entries(a.condiciones ?? {})) q = q.eq(columna, valor);
  const { data, error } = await q.select("id");
  if (error) fallar(a.ruta, mensajeDeError(error));
  if (!data?.length) fallar(a.ruta, a.sinEfecto ?? "No se pudo anular.");
  const destino = a.destino ?? a.ruta;
  revalidatePath(destino);
  exito(destino, a.ok);
}
