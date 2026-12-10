import "server-only";
import webpush from "web-push";

/** Claves VAPID: identifican a esta app ante el servicio de notificaciones del celular (Google, Apple, Mozilla). */
export interface ConfigPush { publicKey: string; privateKey: string; subject: string }

export interface SuscripcionPush { endpoint: string; p256dh: string; auth: string }

/** Lo que muestra el service worker (public/sw.js). Claves cortas: el contenido viaja cifrado y con límite de tamaño. */
export interface MensajePush { titulo: string; cuerpo: string | null; link: string | null; tag: string; urgente?: boolean }

export type ResultadoPush =
  | { ok: true }
  | { ok: false; vencida: boolean; error: string };

export type EnviarPushFn = (s: SuscripcionPush, m: MensajePush, cfg: ConfigPush) => Promise<ResultadoPush>;

export function armarPayload(m: MensajePush): string {
  return JSON.stringify({
    t: m.titulo.slice(0, 120),
    b: (m.cuerpo ?? "").slice(0, 400),
    u: m.link && m.link.startsWith("/") && !m.link.startsWith("//") ? m.link : "/notificaciones",   // solo rutas propias
    g: m.tag,
  });
}

export const enviarPush: EnviarPushFn = async (s, m, cfg) => {
  try {
    await webpush.sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      armarPayload(m),
      {
        vapidDetails: { subject: cfg.subject, publicKey: cfg.publicKey, privateKey: cfg.privateKey },
        TTL: 60 * 60 * 24,                       // si el celular está apagado, se entrega hasta 1 día después
        urgency: m.urgente ? "high" : "normal",
        timeout: 10_000,
      },
    );
    return { ok: true };
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    // El servicio explica el rechazo en el cuerpo (p. ej. Apple: {"reason":"BadJwtToken"}). No trae datos personales.
    const motivo = String((e as { body?: unknown }).body ?? "").replace(/\s+/g, " ").slice(0, 150);
    // 404/410: el dispositivo se desuscribió o cambió; no tiene sentido reintentar.
    if (status === 404 || status === 410) return { ok: false, vencida: true, error: `dispositivo dado de baja (${status})` };
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, vencida: false, error: status ? `servicio de notificaciones respondió ${status}${motivo ? `: ${motivo}` : ""}` : msg.slice(0, 200) };
  }
};
