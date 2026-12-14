import { fila, filas } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";

export interface NotificacionFila { id: string; titulo: string; cuerpo: string | null; link: string | null; leida_at: string | null; creado_at: string; urgente: boolean; tipo: string }

export async function listarNotificaciones(limite = 200): Promise<NotificacionFila[]> {
  const supabase = await createClient();
  const data = filas(await supabase.from("notificaciones").select("id,titulo,cuerpo,link,leida_at,creado_at,urgente,tipo").is("anulado_at", null)
    .order("creado_at", { ascending: false }).limit(limite), "las notificaciones");
  return data as NotificacionFila[];
}

export async function contarNoLeidas(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("notificaciones").select("id", { count: "exact", head: true }).is("leida_at", null).is("anulado_at", null);
  return count ?? 0;
}

export async function emailHabilitado(usuarioId: string): Promise<boolean> {
  const supabase = await createClient();
  const data = fila(await supabase.from("preferencias_notificacion").select("habilitado").eq("usuario_id", usuarioId).eq("canal", "email").eq("tipo", "*").is("anulado_at", null).maybeSingle(), "la preferencia de correo");
  return (data as { habilitado: boolean } | null)?.habilitado ?? true;
}

export interface ReglaFila {
  id: string; nombre: string; tipo_objeto: string; base: "fecha" | "km" | "ambos"; anticipaciones_dias: number[];
  anticipacion_km: number | null; roles_destino: string[]; canales: string[]; activa: boolean;
}
export async function listarReglas(): Promise<ReglaFila[]> {
  const supabase = await createClient();
  return filas(await supabase.from("recordatorio_reglas").select("id,nombre,tipo_objeto,base,anticipaciones_dias,anticipacion_km,roles_destino,canales,activa").is("anulado_at", null).order("nombre"), "las reglas de aviso") as ReglaFila[];
}

export interface EstadoWhatsApp { telefono: string | null; activo: boolean; consentimiento_at: string | null }
export async function estadoWhatsApp(usuarioId: string): Promise<EstadoWhatsApp> {
  const supabase = await createClient();
  const [{ data: p }, { data: pr }] = await Promise.all([
    supabase.from("perfiles").select("telefono_whatsapp").eq("id", usuarioId).maybeSingle(),
    supabase.from("preferencias_notificacion").select("habilitado,consentimiento_at").eq("usuario_id", usuarioId).eq("canal", "whatsapp").eq("tipo", "*").is("anulado_at", null).maybeSingle(),
  ]);
  const pref = pr as { habilitado: boolean; consentimiento_at: string | null } | null;
  return { telefono: (p as { telefono_whatsapp: string | null } | null)?.telefono_whatsapp ?? null, activo: !!pref?.habilitado && !!pref.consentimiento_at, consentimiento_at: pref?.consentimiento_at ?? null };
}

/** Interruptor del canal WhatsApp (tabla configuracion). Apagado por defecto: la pantalla no lo ofrece. */
export async function whatsappHabilitado(): Promise<boolean> {
  const supabase = await createClient();
  return fila(await supabase.rpc("whatsapp_habilitado"), "si WhatsApp está habilitado") === true;
}
