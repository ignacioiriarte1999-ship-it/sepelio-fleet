import { z } from "zod";

/**
 * Variables PÚBLICAS (llegan al navegador). Solo URL y clave anónima/publicable:
 * son seguras de exponer porque TODO el acceso a datos lo restringe RLS.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
});

/** Variables SECRETAS: solo servidor. Nunca importar este módulo desde un componente cliente. */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  CRON_SECRET: z.string().min(32),
});

export function publicEnv() {
  // Next solo inlinea NEXT_PUBLIC_* cuando se referencian de forma literal.
  return publicSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

export function serverEnv() {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() no puede ejecutarse en el navegador");
  }
  return serverSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
  });
}

/** Email transaccional (Resend). Opcional: sin configurar, los envíos quedan en cola sin gastar intentos. */
export function emailEnv(): { apiKey: string; from: string; appUrl: string } | null {
  if (typeof window !== "undefined") throw new Error("emailEnv() no puede ejecutarse en el navegador");
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const appUrl = process.env.APP_URL;
  if (!apiKey || !from || !appUrl) return null;
  return z.object({ apiKey: z.string().min(10), from: z.string().min(3), appUrl: z.string().url() }).safeParse({ apiKey, from, appUrl }).data ?? null;
}

/** WhatsApp Cloud API (Meta). Para ENVIAR hacen falta token y id de número; el webhook usa su propio par de secretos. */
export function whatsappEnv(): { token: string; phoneNumberId: string; idioma: string } | null {
  if (typeof window !== "undefined") throw new Error("whatsappEnv() no puede ejecutarse en el navegador");
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId || token.length < 10 || !/^\d{5,25}$/.test(phoneNumberId)) return null;
  return { token, phoneNumberId, idioma: process.env.WHATSAPP_TEMPLATE_LANG || "es_AR" };
}

/**
 * Notificaciones push (Web Push). Opcional: sin claves, los avisos siguen en la bandeja y los push esperan en cola.
 * La clave pública no es secreta (el navegador la necesita para suscribirse); la privada, sí.
 */
export function pushEnv(): { publicKey: string; privateKey: string; subject: string } | null {
  if (typeof window !== "undefined") throw new Error("pushEnv() no puede ejecutarse en el navegador");
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const dominio = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const subject = process.env.VAPID_SUBJECT || process.env.APP_URL || (dominio ? `https://${dominio}` : "");
  const b64url = /^[A-Za-z0-9_-]+$/;
  if (!publicKey || !privateKey || !b64url.test(publicKey) || !b64url.test(privateKey)) return null;
  if (publicKey.length < 80 || privateKey.length < 40 || !/^(https:\/\/|mailto:)/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export function whatsappWebhookEnv(): { appSecret: string; verifyToken: string } | null {
  if (typeof window !== "undefined") throw new Error("whatsappWebhookEnv() no puede ejecutarse en el navegador");
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!appSecret || !verifyToken || appSecret.length < 16 || verifyToken.length < 16) return null;
  return { appSecret, verifyToken };
}

/** Estado de configuración sin revelar valores (para /api/health). */
export function estadoConfiguracion() {
  const pub = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return { supabasePublico: pub.success, email: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM && process.env.APP_URL), whatsapp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID), push: !!pushEnv(), limitadorLogin: !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.CRON_SECRET) };
}
