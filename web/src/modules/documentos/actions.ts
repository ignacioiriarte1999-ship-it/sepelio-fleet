"use server";
import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { detectarMime, documentoSchema, EXTENSION, MAX_BYTES, sanearNombre } from "./schemas";

const uuid = z.string().uuid();

function rutaDe(entidad: "vehiculo" | "chofer", id: string) {
  return entidad === "vehiculo" ? `/vehiculos/${id}` : `/choferes/${id}`;
}

/** Vehículos: admin u operador. Documentos de personas (datos sensibles): solo admin. */
async function autorizar(entidad: "vehiculo" | "chofer") {
  return entidad === "vehiculo" ? exigirRol("admin", "operador") : exigirRol("admin");
}

export async function subirDocumento(entidad: "vehiculo" | "chofer", entidadId: string, formData: FormData) {
  await autorizar(entidad);
  const ruta = rutaDe(entidad, entidadId);
  if (!uuid.safeParse(entidadId).success) fallar("/", "Identificador inválido");

  const p = documentoSchema.safeParse({ ...Object.fromEntries(formData), entidad });
  if (!p.success) fallar(ruta, primerError(p.error));

  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) fallar(ruta, "Elegí un archivo.");
  if (archivo.size > MAX_BYTES) fallar(ruta, "El archivo supera los 10 MB.");
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const mime = detectarMime(bytes);
  if (!mime) fallar(ruta, "Formato no permitido: solo PDF, JPG, PNG o WebP.");

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const carpeta = entidad === "vehiculo" ? "vehiculos" : "choferes";
  const path = `${carpeta}/${entidadId}/${randomUUID()}.${EXTENSION[mime]}`;

  const supabase = await createClient();
  const col = entidad === "vehiculo" ? "vehiculo_id" : "chofer_id";

  // Renovación: si ya hay uno vigente del mismo tipo, el nuevo lo reemplaza (queda en el historial).
  let reemplazaA: string | null = null;
  if (p.data.tipo !== "otro") {
    const { data: previo } = await supabase.from("documentos").select("id").eq(col, entidadId)
      .eq("tipo", p.data.tipo).eq("vigente", true).is("anulado_at", null).maybeSingle();
    reemplazaA = (previo as { id: string } | null)?.id ?? null;
  }

  // 1) Objeto en Storage privado (la política exige carpeta conocida y rol operativo).
  const subida = await supabase.storage.from("documentos").upload(path, bytes, { contentType: mime, upsert: false });
  if (subida.error) fallar(ruta, "No se pudo subir el archivo: " + subida.error.message);

  // 2) Metadatos. Si falla algo, el objeto queda huérfano (Storage no permite borrar por API; ver docs).
  const { data: arch, error: e1 } = await supabase.from("archivos").insert({
    bucket: "documentos", path, nombre_original: sanearNombre(archivo.name), mime, bytes: archivo.size, sha256,
    clasificacion: entidad === "chofer" ? "sensible" : "normal",
  }).select("id").single();
  if (e1) fallar(ruta, mensajeDeError(e1));

  const { error: e2 } = await supabase.from("documentos").insert({
    [col]: entidadId, tipo: p.data.tipo, numero: p.data.numero, emision: p.data.emision,
    vencimiento: p.data.vencimiento, archivo_id: arch.id, reemplaza_a: reemplazaA,
  });
  if (e2) fallar(ruta, mensajeDeError(e2));

  revalidatePath(ruta);
  exito(ruta, reemplazaA ? "Documento renovado (el anterior quedó en el historial)" : "Documento cargado");
}

export async function anularDocumento(entidad: "vehiculo" | "chofer", entidadId: string, documentoId: string, formData: FormData) {
  await autorizar(entidad);
  const ruta = rutaDe(entidad, entidadId);
  const motivo = z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").safeParse(formData.get("motivo"));
  if (!motivo.success) fallar(ruta, primerError(motivo.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("documentos").update({ motivo_anulacion: motivo.data }).eq("id", documentoId).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular el documento.");
  revalidatePath(ruta);
  exito(ruta, "Documento anulado");
}
