import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { interpretarWebhook } from "@/lib/whatsapp";

/** Aplica el webhook ya verificado. Todo es idempotente: Meta puede reenviar el mismo evento. */
export async function procesarWebhookWhatsApp(supabase: SupabaseClient, payload: unknown): Promise<{ estados: number; bajas: number }> {
  const { estados, bajas } = interpretarWebhook(payload);
  for (const e of estados) {
    const { error } = await supabase.rpc("registrar_estado_envio", { p_id_externo: e.id, p_estado: e.estado, p_evento_id: e.evento, p_error: e.error });
    if (error) throw new Error("registrar_estado_envio: " + error.message);
  }
  for (const tel of bajas) {
    const { error } = await supabase.rpc("baja_whatsapp", { p_digitos: tel });
    if (error) throw new Error("baja_whatsapp: " + error.message);
  }
  return { estados: estados.length, bajas: bajas.length };
}
