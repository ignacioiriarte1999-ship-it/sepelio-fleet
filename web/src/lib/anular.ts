import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivo as motivoValido } from "@/lib/validacion";
import type { RolUsuario, TablaAnulable } from "@/types/database";

interface ConsultaAnulacion {
  eq(columna: string, valor: string): ConsultaAnulacion;
  select(columnas: "id"): Promise<{ data: { id: string }[] | null; error: { code?: string; message: string } | null }>;
}

export interface Anulacion {
  /** Tabla y fila que se anulan. El nombre se valida contra el esquema real. */
  tabla: TablaAnulable;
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
  // `tabla` es una unión, así que TypeScript no puede resolver una sola forma de update: se le dice acá,
  // una vez, en vez de repetir la consulta en cada módulo. Todas estas tablas tienen `motivo_anulacion` e `id`.
  const tabla = supabase.from(a.tabla) as unknown as {
    update(cambios: { motivo_anulacion: string }): ConsultaAnulacion;
  };
  let q = tabla.update({ motivo_anulacion: m.data }).eq("id", a.id);
  for (const [columna, valor] of Object.entries(a.condiciones ?? {})) q = q.eq(columna, valor);
  const { data, error } = await q.select("id");
  if (error) fallar(a.ruta, mensajeDeError(error));
  if (!data?.length) fallar(a.ruta, a.sinEfecto ?? "No se pudo anular.");
  const destino = a.destino ?? a.ruta;
  revalidatePath(destino);
  exito(destino, a.ok);
}
