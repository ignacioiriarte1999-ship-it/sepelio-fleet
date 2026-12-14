"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { normalizarTelefonoAR } from "@/lib/whatsapp";
import { leerRegla } from "./schemas";

export async function marcarLeida(id: string) {
  await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  if (!z.string().uuid().safeParse(id).success) fallar("/notificaciones", "Identificador inválido");
  const supabase = await createClient();
  const { error } = await supabase.from("notificaciones").update({ leida_at: new Date().toISOString() }).eq("id", id).is("leida_at", null);
  if (error) fallar("/notificaciones", mensajeDeError(error));
  revalidatePath("/notificaciones");
  exito("/notificaciones");
}

export async function marcarTodasLeidas() {
  await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const supabase = await createClient();
  const { error } = await supabase.from("notificaciones").update({ leida_at: new Date().toISOString() }).is("leida_at", null);
  if (error) fallar("/notificaciones", mensajeDeError(error));
  revalidatePath("/notificaciones");
  exito("/notificaciones", "Todas marcadas como leídas");
}

export async function guardarPreferencias(formData: FormData) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const supabase = await createClient();
  const { error } = await supabase.from("preferencias_notificacion")
    .upsert({ usuario_id: perfil.id, canal: "email", tipo: "*", habilitado: formData.get("email") === "on" }, { onConflict: "usuario_id,canal,tipo" });
  if (error) fallar("/notificaciones/preferencias", mensajeDeError(error));
  revalidatePath("/notificaciones/preferencias");
  exito("/notificaciones/preferencias", "Preferencias guardadas");
}

/** Solo admin (RLS lo refuerza). WhatsApp se habilita en su etapa. */
export async function actualizarRegla(id: string, formData: FormData) {
  await exigirRol("admin");
  const ruta = "/configuracion/recordatorios";
  const p = leerRegla(formData);
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { data: regla } = await supabase.from("recordatorio_reglas").select("base,canales").eq("id", id).maybeSingle();
  const reglaActual = regla as { base: string; canales: string[] } | null;
  const base = reglaActual?.base;
  // Con WhatsApp apagado el formulario no muestra ese canal: se conserva tal cual estaba en la regla.
  const waEncendido = (await supabase.rpc("whatsapp_habilitado")).data === true;
  const conWhatsapp = waEncendido ? p.data.whatsapp : (reglaActual?.canales ?? []).includes("whatsapp");
  if (!base) fallar(ruta, "Regla inexistente.");
  if ((base === "km" || base === "ambos") && p.data.anticipacion_km === null) fallar(ruta, "Esta regla usa kilometraje: indicá la anticipación en km.");
  const { data, error } = await supabase.from("recordatorio_reglas").update({
    anticipaciones_dias: p.data.anticipaciones, anticipacion_km: p.data.anticipacion_km, roles_destino: p.data.roles,
    canales: ["in_app", ...(p.data.email ? ["email" as const] : []), ...(conWhatsapp ? ["whatsapp" as const] : [])], activa: p.data.activa,
  }).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar la regla.");
  revalidatePath(ruta);
  exito(ruta, "Regla actualizada");
}

/** Opt-in a WhatsApp: número propio + consentimiento explícito. La BD lo registra (y lo audita) con fecha. */
export async function activarWhatsapp(formData: FormData) {
  await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const ruta = "/notificaciones/preferencias";
  if (formData.get("acepto") !== "on") fallar(ruta, "Para activar WhatsApp tenés que aceptar recibir los avisos.");
  const tel = normalizarTelefonoAR(String(formData.get("telefono") ?? ""));
  if (!tel.ok) fallar(ruta, tel.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("guardar_whatsapp", { p_telefono: tel.telefono, p_acepta: true });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "WhatsApp activado. Podés darte de baja cuando quieras, acá o respondiendo BAJA.");
}

export async function desactivarWhatsapp() {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const ruta = "/notificaciones/preferencias";
  const supabase = await createClient();
  const { data } = await supabase.from("perfiles").select("telefono_whatsapp").eq("id", perfil.id).maybeSingle();
  // La función hace `nullif(btrim(p_telefono), '')`: mandar "" es lo mismo que mandar null.
  const { error } = await supabase.rpc("guardar_whatsapp", { p_telefono: data?.telefono_whatsapp ?? "", p_acepta: false });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "WhatsApp desactivado");
}
