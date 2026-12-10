import { createECDH } from "node:crypto";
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

/** Valor de una variable tolerando errores comunes al pegarla: espacios, comillas o «NOMBRE=» adelante. */
function limpiarVar(v: string | undefined): string {
  const sinComillas = (x: string) => x.trim().replace(/^["']|["']$/g, "").trim();
  return sinComillas(sinComillas(v ?? "").replace(/^[A-Z][A-Z0-9_]*=/, ""));
}

/**
 * Contacto que va firmado en cada push («sub» del JWT VAPID). Apple rechaza con 403 BadJwtToken uno que no sea
 * mailto: válido o el https de un dominio público (localhost, IPs, rutas o puertos), así que se normaliza al dominio.
 * Orden: VAPID_SUBJECT, el dominio de producción que informa Vercel y APP_URL.
 */
export function contactoPush(): string {
  const candidatos = [process.env.VAPID_SUBJECT, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.APP_URL].map(limpiarVar);
  for (const c of candidatos) {
    if (!c) continue;
    if (c.startsWith("mailto:")) {
      if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return c;
      continue;
    }
    try {
      const host = new URL(/^[a-z]+:\/\//i.test(c) ? c : `https://${c}`).hostname.toLowerCase();
      const local = host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".test")
        || /^[\d.]+$/.test(host) || host.includes(":") || !host.includes(".");
      if (!local) return `https://${host}`;
    } catch { /* valor inválido: se prueba el siguiente */ }
  }
  return "";
}

/** La clave pública VAPID tiene que ser la que corresponde a la privada (si no, Apple/Google rechazan con 403). */
function clavesForman(publicKey: string, privateKey: string): boolean {
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
    return ecdh.getPublicKey().equals(Buffer.from(publicKey, "base64url"));
  } catch {
    return false;
  }
}

/** Por qué el push está (o no) listo. Sin valores: se puede mostrar en /api/health. */
export function diagnosticoPush(): "ok" | "faltan_claves" | "clave_publica_invalida" | "clave_privada_invalida" | "claves_no_coinciden" | "falta_contacto" {
  return leerPush().motivo;
}

function leerPush() {
  const publicKey = limpiarVar(process.env.VAPID_PUBLIC_KEY);
  const privateKey = limpiarVar(process.env.VAPID_PRIVATE_KEY);
  const subject = contactoPush();
  const b64url = /^[A-Za-z0-9_-]+$/;
  if (!publicKey || !privateKey) return { motivo: "faltan_claves" as const, cfg: null };
  if (!b64url.test(publicKey) || publicKey.length < 80) return { motivo: "clave_publica_invalida" as const, cfg: null };
  if (!b64url.test(privateKey) || privateKey.length < 40) return { motivo: "clave_privada_invalida" as const, cfg: null };
  if (!clavesForman(publicKey, privateKey)) return { motivo: "claves_no_coinciden" as const, cfg: null };
  if (!subject) return { motivo: "falta_contacto" as const, cfg: null };
  return { motivo: "ok" as const, cfg: { publicKey, privateKey, subject } };
}

/**
 * Notificaciones push (Web Push). Opcional: sin claves, los avisos siguen en la bandeja y los push esperan en cola.
 * La clave pública no es secreta (el navegador la necesita para suscribirse); la privada, sí.
 */
export function pushEnv(): { publicKey: string; privateKey: string; subject: string } | null {
  if (typeof window !== "undefined") throw new Error("pushEnv() no puede ejecutarse en el navegador");
  return leerPush().cfg;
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
  return { supabasePublico: pub.success, email: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM && process.env.APP_URL), whatsapp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID), push: diagnosticoPush(), contactoPush: contactoPush().replace(/^mailto:.*/, "mailto") || null, limitadorLogin: !!(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.CRON_SECRET) };
}
