"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { guardarArchivo } from "@/lib/archivos";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { distribucionSchema, gastoSchema, lineasManuales, motivoSchema } from "./schemas";

export async function crearGasto(formData: FormData) {
  await exigirRol("admin", "gerente", "operador");
  const p = gastoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar("/gastos/nuevo", primerError(p.error));
  const supabase = await createClient();
  const id = randomUUID();                       // el operador no puede editar luego: el comprobante va con el alta
  let archivoId: string | null = null;
  const archivo = formData.get("comprobante");
  if (archivo instanceof File && archivo.size > 0) {
    const r = await guardarArchivo(supabase, { bucket: "comprobantes", carpeta: "gastos", entidadId: id, archivo });
    if ("error" in r) fallar("/gastos/nuevo", r.error);
    archivoId = r.id;
  }
  const { error } = await supabase.from("gastos").insert({ id, ...p.data, archivo_id: archivoId });
  if (error) fallar("/gastos/nuevo", mensajeDeError(error));
  revalidatePath("/gastos");
  exito(`/gastos/${id}`, "Gasto registrado (pendiente de aprobación)");
}

async function cambiarAprobacion(id: string, estado: "aprobado" | "rechazado", mensaje: string) {
  await exigirRol("admin", "gerente");
  const ruta = `/gastos/${id}`;
  const supabase = await createClient();
  // El trigger de la BD impone: solo admin/gerente y nadie aprueba lo que cargó él mismo (salvo admin).
  const { data, error } = await supabase.from("gastos").update({ estado_aprobacion: estado }).eq("id", id).eq("estado_aprobacion", "pendiente").select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo cambiar el estado (ya resuelto, anulado o sin permiso).");
  revalidatePath("/gastos");
  exito(ruta, mensaje);
}
export async function aprobarGasto(id: string) { await cambiarAprobacion(id, "aprobado", "Gasto aprobado"); }
export async function rechazarGasto(id: string) { await cambiarAprobacion(id, "rechazado", "Gasto rechazado"); }

export async function anularGasto(id: string, formData: FormData) {
  await exigirRol("admin", "gerente");
  const ruta = `/gastos/${id}`;
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("gastos").update({ motivo_anulacion: p.data.motivo }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular.");
  revalidatePath("/gastos");
  exito("/gastos", "Gasto anulado");
}

export async function distribuirGasto(id: string, formData: FormData) {
  await exigirRol("admin", "gerente");
  const ruta = `/gastos/${id}`;
  const raw = Object.fromEntries(formData);
  const p = distribucionSchema.safeParse(raw);
  if (!p.success) fallar(ruta, primerError(p.error));
  const manual = p.data.criterio === "manual" ? lineasManuales(raw) : null;
  if (p.data.criterio === "manual" && !manual?.length) fallar(ruta, "Cargá el importe de al menos un vehículo.");
  const supabase = await createClient();
  // Un gasto general se reparte entre vehículos O entre servicios (nunca ambos: así no se cuenta dos veces).
  const { error } = p.data.destino === "servicios"
    ? await supabase.rpc("distribuir_gasto_servicios", { p_request_id: randomUUID(), p_gasto: id, p_criterio: p.data.criterio, p_desde: p.data.desde, p_hasta: p.data.hasta, p_confirmar: true })
    : await supabase.rpc("distribuir_gasto", { p_request_id: randomUUID(), p_gasto: id, p_criterio: p.data.criterio, p_desde: p.data.desde, p_hasta: p.data.hasta, p_manual: manual, p_confirmar: true });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "Distribución confirmada");
}

export async function anularDistribucion(gastoId: string, distribucionId: string, formData: FormData) {
  await exigirRol("admin", "gerente");
  const ruta = `/gastos/${gastoId}`;
  const p = motivoSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data, error } = await supabase.from("distribuciones_costo").update({ motivo_anulacion: p.data.motivo }).eq("id", distribucionId).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo anular la distribución.");
  revalidatePath(ruta);
  exito(ruta, "Distribución anulada: ya se puede volver a distribuir");
}
