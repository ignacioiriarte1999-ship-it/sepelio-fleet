import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { detectarMime, EXTENSION, MAX_BYTES, sanearNombre } from "@/modules/documentos/schemas";

export type Bucket = "documentos" | "comprobantes";

/**
 * Valida (firma real, 10 MB) y sube un archivo a Storage privado con la sesión del usuario,
 * y registra sus metadatos en `archivos`. Devuelve el id o un mensaje de error.
 * Si el registro falla tras subir, el objeto queda huérfano (Storage no permite borrar por API).
 */
export async function guardarArchivo(
  supabase: SupabaseClient,
  o: { bucket: Bucket; carpeta: string; entidadId: string; archivo: File; sensible?: boolean },
): Promise<{ id: string } | { error: string }> {
  if (o.archivo.size === 0) return { error: "Elegí un archivo." };
  if (o.archivo.size > MAX_BYTES) return { error: "El archivo supera los 10 MB." };
  const bytes = new Uint8Array(await o.archivo.arrayBuffer());
  const mime = detectarMime(bytes);
  if (!mime) return { error: "Formato no permitido: solo PDF, JPG, PNG o WebP." };
  const path = `${o.carpeta}/${o.entidadId}/${randomUUID()}.${EXTENSION[mime]}`;
  const subida = await supabase.storage.from(o.bucket).upload(path, bytes, { contentType: mime, upsert: false });
  if (subida.error) return { error: "No se pudo subir el archivo: " + subida.error.message };
  const { data, error } = await supabase.from("archivos").insert({
    bucket: o.bucket, path, nombre_original: sanearNombre(o.archivo.name), mime, bytes: o.archivo.size,
    sha256: createHash("sha256").update(bytes).digest("hex"), clasificacion: o.sensible ? "sensible" : "normal",
  }).select("id").single();
  if (error) return { error: error.message.split("\n")[0] ?? "No se pudo registrar el archivo" };
  return { id: (data as { id: string }).id };
}
