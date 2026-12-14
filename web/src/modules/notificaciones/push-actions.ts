"use server";
import { pushEnv } from "@/lib/env";
import { mensajeDeError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { despacharEnvios } from "./despacho";
import { suscripcionPushSchema } from "./schemas";

type Resultado = { ok: true; mensaje?: string } | { ok: false; error: string };
const TODOS = ["admin", "gerente", "operador", "chofer", "consulta"] as const;

/** Activa las notificaciones en el dispositivo desde el que se llama (cada uno, para sí mismo). */
export async function guardarSuscripcionPush(datos: unknown): Promise<Resultado> {
  await exigirRol(...TODOS);
  const p = suscripcionPushSchema.safeParse(datos);
  if (!p.success) return { ok: false, error: "El navegador entregó una suscripción inválida. Probá de nuevo." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("registrar_suscripcion_push", {
    p_endpoint: p.data.endpoint, p_p256dh: p.data.keys.p256dh, p_auth: p.data.keys.auth, p_dispositivo: p.data.dispositivo ?? undefined,
  });
  return error ? { ok: false, error: mensajeDeError(error) } : { ok: true };
}

export async function quitarSuscripcionPush(endpoint: string): Promise<Resultado> {
  await exigirRol(...TODOS);
  if (typeof endpoint !== "string" || endpoint.length > 1000) return { ok: false, error: "Suscripción inválida" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("quitar_suscripcion_push", { p_endpoint: endpoint });
  return error ? { ok: false, error: mensajeDeError(error) } : { ok: true };
}

/** Crea un aviso de prueba para uno mismo y lo despacha en el momento (sin esperar al envío programado). */
export async function enviarPushDePrueba(): Promise<Resultado> {
  await exigirRol(...TODOS);
  const cfg = pushEnv();
  if (!cfg) return { ok: false, error: "El envío de notificaciones todavía no está configurado en el servidor." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("probar_push");
  if (error) return { ok: false, error: mensajeDeError(error) };
  try {
    const r = await despacharEnvios(createServiceClient(), { email: null, whatsapp: null, push: cfg });
    if (r.enviados === 0) return { ok: false, error: "No se pudo entregar la notificación. Desactivalas y volvé a activarlas en este dispositivo." };
    return { ok: true, mensaje: "Enviada: debería aparecer en unos segundos." };
  } catch (e) {
    console.error("[push/prueba]", e instanceof Error ? e.message : e);
    return { ok: false, error: "Falló el envío. Probá de nuevo en un rato." };
  }
}
