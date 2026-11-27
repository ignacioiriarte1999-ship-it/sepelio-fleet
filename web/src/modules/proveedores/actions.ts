"use server";
import { revalidatePath } from "next/cache";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivoSchema } from "@/modules/vehiculos/schemas";
import { proveedorSchema } from "./schemas";

export async function crearProveedor(formData: FormData) {
  await exigirRol("admin", "operador");
  const p = proveedorSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/proveedores/nuevo", primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("proveedores").insert({ ...p.data, activo: true }).select("id").single();
  if (error) fallar("/proveedores/nuevo", mensajeDeError(error));
  revalidatePath("/proveedores");
  exito(`/proveedores/${data.id}`, "Proveedor creado");
}

export async function actualizarProveedor(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/proveedores/${id}`;
  const p = proveedorSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("proveedores").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar.");
  revalidatePath("/proveedores");
  exito(ruta, "Cambios guardados");
}

export async function anularProveedor(id: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/proveedores/${id}`;
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("proveedores").update({ motivo_anulacion: p.data.motivo }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/proveedores");
  exito("/proveedores", "Proveedor anulado");
}
