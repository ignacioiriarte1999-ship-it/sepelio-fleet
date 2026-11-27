import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { construirEmail, enviarEmail, type ConfigEmail } from "@/lib/email";
import { enviarWhatsApp, type ConfigWhatsApp } from "@/lib/whatsapp";

interface EnvioReclamado {
  id: string; notificacion_id: string; canal: "in_app" | "email" | "whatsapp"; destino: string;
  titulo: string; cuerpo: string | null; link: string | null; intentos: number; plantilla: string | null; variables: unknown; urgente?: boolean;
}
export interface Canales { email: ConfigEmail | null; whatsapp: ConfigWhatsApp | null }
export interface ResumenDespacho { omitido?: string; reclamados: number; enviados: number; fallidos: number }

/**
 * Toma un lote de la cola SOLO de los canales configurados (la BD lo "alquila" con SKIP LOCKED, así dos
 * ejecuciones simultáneas no envían lo mismo), envía y registra el resultado. Un canal sin configurar no
 * se reclama: sus envíos esperan en cola sin gastar intentos.
 */
export async function despacharEnvios(supabase: SupabaseClient, canales: Canales, limite = 20, fetchFn: typeof fetch = fetch): Promise<ResumenDespacho> {
  const activos = [canales.email && "email", canales.whatsapp && "whatsapp"].filter(Boolean) as string[];
  if (activos.length === 0) return { omitido: "sin_canales_configurados", reclamados: 0, enviados: 0, fallidos: 0 };
  const { data, error } = await supabase.rpc("reclamar_envios", { p_limite: limite, p_canales: activos });
  if (error) throw new Error("reclamar_envios: " + error.message);
  const lote = (data ?? []) as EnvioReclamado[];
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
    } else {
      motivo = `canal ${e.canal} no disponible`;
    }
    const { error: e2 } = await supabase.rpc("marcar_envio", { p_id: e.id, p_ok: ok, p_id_externo: idExterno, p_error: motivo });
    if (e2) throw new Error("marcar_envio: " + e2.message);
    if (ok) enviados++; else fallidos++;
  }
  return { reclamados: lote.length, enviados, fallidos };
}
