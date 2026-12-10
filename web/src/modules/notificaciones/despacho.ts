import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { construirEmail, enviarEmail, type ConfigEmail } from "@/lib/email";
import { enviarPush, type ConfigPush, type EnviarPushFn } from "@/lib/push";
import { enviarWhatsApp, type ConfigWhatsApp } from "@/lib/whatsapp";

interface EnvioReclamado {
  id: string; notificacion_id: string; canal: "in_app" | "email" | "whatsapp" | "push"; destino: string;
  titulo: string; cuerpo: string | null; link: string | null; intentos: number; plantilla: string | null; variables: unknown; urgente?: boolean;
}
export interface Canales { email: ConfigEmail | null; whatsapp: ConfigWhatsApp | null; push?: ConfigPush | null }
export interface ResumenDespacho { omitido?: string; reclamados: number; enviados: number; fallidos: number }

/**
 * Toma un lote de la cola SOLO de los canales configurados (la BD lo "alquila" con SKIP LOCKED, así dos
 * ejecuciones simultáneas no envían lo mismo), envía y registra el resultado. Un canal sin configurar no
 * se reclama: sus envíos esperan en cola sin gastar intentos.
 */
export async function despacharEnvios(supabase: SupabaseClient, canales: Canales, limite = 20, fetchFn: typeof fetch = fetch,
  enviarPushFn: EnviarPushFn = enviarPush): Promise<ResumenDespacho> {
  const activos = [canales.email && "email", canales.whatsapp && "whatsapp", canales.push && "push"].filter(Boolean) as string[];
  if (activos.length === 0) return { omitido: "sin_canales_configurados", reclamados: 0, enviados: 0, fallidos: 0 };
  const { data, error } = await supabase.rpc("reclamar_envios", { p_limite: limite, p_canales: activos });
  if (error) throw new Error("reclamar_envios: " + error.message);
  const lote = (data ?? []) as EnvioReclamado[];
  // Push: el destino es el id del dispositivo; sus claves se buscan acá (las dadas de baja no vuelven).
  const idsPush = lote.filter((e) => e.canal === "push").map((e) => e.destino);
  const dispositivos = new Map<string, { endpoint: string; p256dh: string; auth: string }>();
  if (idsPush.length > 0) {
    const { data: subs, error: e3 } = await supabase.from("suscripciones_push").select("id,endpoint,p256dh,auth")
      .in("id", idsPush).is("anulado_at", null);
    if (e3) throw new Error("suscripciones_push: " + e3.message);
    for (const s of (subs ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[]) dispositivos.set(s.id, s);
  }
  let enviados = 0, fallidos = 0;
  for (const e of lote) {
    let ok = false, idExterno: string | null = null, motivo: string | null = null;
    if (e.canal === "email" && canales.email) {
      const r = await enviarEmail({ para: e.destino, idempotencia: e.id, ...construirEmail(e, canales.email.appUrl) }, canales.email, fetchFn);
      if (r.ok) { ok = true; idExterno = r.id; } else motivo = r.error;
    } else if (e.canal === "whatsapp" && canales.whatsapp) {
      const vars = Array.isArray(e.variables) ? e.variables.map(String) : [];
      if (!e.plantilla) motivo = "envío de WhatsApp sin plantilla";
      else {
        const r = await enviarWhatsApp({ telefono: e.destino, plantilla: e.plantilla, variables: vars }, canales.whatsapp, fetchFn);
        if (r.ok) { ok = true; idExterno = r.id; } else motivo = r.error;
      }
    } else if (e.canal === "push" && canales.push) {
      const sub = dispositivos.get(e.destino);
      const r = sub
        ? await enviarPushFn(sub, { titulo: e.titulo, cuerpo: e.cuerpo, link: e.link, tag: e.notificacion_id, urgente: e.urgente }, canales.push)
        : { ok: false as const, vencida: true, error: "dispositivo dado de baja" };
      if (r.ok) ok = true; else motivo = r.error;
      // Enviado → se registra el último envío; vencido → baja del dispositivo y cancela lo pendiente (no se reintenta).
      if (r.ok || r.vencida) {
        const { error: e4 } = await supabase.rpc("resultado_suscripcion_push", { p_id: e.destino, p_vigente: r.ok });
        if (e4) throw new Error("resultado_suscripcion_push: " + e4.message);
      }
      if (!r.ok && r.vencida) { fallidos++; continue; }
    } else {
      motivo = `canal ${e.canal} no disponible`;
    }
    const { error: e2 } = await supabase.rpc("marcar_envio", { p_id: e.id, p_ok: ok, p_id_externo: idExterno, p_error: motivo });
    if (e2) throw new Error("marcar_envio: " + e2.message);
    if (ok) enviados++; else fallidos++;
  }
  return { reclamados: lote.length, enviados, fallidos };
}
