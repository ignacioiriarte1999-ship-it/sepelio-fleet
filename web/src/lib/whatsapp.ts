import { createHmac, timingSafeEqual } from "node:crypto";

export interface ConfigWhatsApp { token: string; phoneNumberId: string; idioma: string }
export interface MensajeWhatsApp { telefono: string; plantilla: string; variables: string[]; }
export type ResultadoWhatsApp = { ok: true; id: string } | { ok: false; error: string; reintentable: boolean };

/** Meta rechaza variables con saltos de línea, tabulaciones o 4+ espacios seguidos, y limita el largo. */
export function limpiarVariable(v: unknown): string {
  const s = String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 500);
  return s === "" ? "-" : s;
}

const CODIGOS_REINTENTABLES = new Set([130429, 131056, 80007, 4, 17, 613]);   // límites de tasa / throttling

/**
 * Envía un mensaje de PLANTILLA por la Cloud API. Se usan siempre plantillas aprobadas (no texto libre),
 * así funcionan fuera de la ventana de 24 h. La API no ofrece clave de idempotencia: la protección contra
 * duplicados es la cola (reclamo exclusivo) y el registro inmediato del id del mensaje.
 */
export async function enviarWhatsApp(m: MensajeWhatsApp, cfg: ConfigWhatsApp, fetchFn: typeof fetch = fetch): Promise<ResultadoWhatsApp> {
  const para = m.telefono.replace(/\D/g, "");
  if (!/^\d{8,15}$/.test(para)) return { ok: false, error: "teléfono inválido", reintentable: false };
  try {
    const r = await fetchFn(`https://graph.facebook.com/v21.0/${cfg.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: para, type: "template",
        template: { name: m.plantilla, language: { code: cfg.idioma },
          components: [{ type: "body", parameters: m.variables.map((v) => ({ type: "text", text: limpiarVariable(v) })) }] },
      }),
    });
    const j = (await r.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { code?: number; message?: string } };
    const id = j.messages?.[0]?.id;
    if (r.ok && id) return { ok: true, id };
    const codigo = j.error?.code;
    const detalle = `${codigo ?? r.status} ${(j.error?.message ?? "").slice(0, 150)}`.trim();
    return { ok: false, error: `HTTP ${r.status} ${detalle}`, reintentable: r.status === 429 || r.status >= 500 || (codigo !== undefined && CODIGOS_REINTENTABLES.has(codigo)) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "error de red", reintentable: true };
  }
}

/** Verifica `X-Hub-Signature-256: sha256=<hex>` = HMAC-SHA256(cuerpo crudo, app secret), en tiempo constante. */
export function firmaMetaValida(cuerpoCrudo: string, cabecera: string | null, appSecret: string): boolean {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(cabecera ?? "");
  if (!m) return false;
  const esperado = createHmac("sha256", appSecret).update(cuerpoCrudo, "utf8").digest();
  return timingSafeEqual(Buffer.from(m[1] as string, "hex"), esperado);
}

export function tokenVerificacionValido(recibido: string | null, esperado: string): boolean {
  if (!recibido) return false;
  const a = Buffer.from(recibido), b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Normaliza un celular argentino a E.164 (+549…). Ante la duda pide el formato internacional. */
export function normalizarTelefonoAR(entrada: string): { ok: true; telefono: string } | { ok: false; error: string } {
  const limpio = entrada.replace(/[\s().-]/g, "");
  const pedir = { ok: false as const, error: "Ingresá el celular en formato internacional, por ejemplo +54 9 11 5555 0000" };
  let d: string;
  if (limpio.startsWith("+")) { d = limpio.slice(1); }
  else if (limpio.startsWith("00")) { d = limpio.slice(2); }
  else { d = limpio; }
  if (!/^\d+$/.test(d)) return pedir;
  if (limpio.startsWith("+") || limpio.startsWith("00")) {
    return /^[1-9]\d{7,14}$/.test(d) ? { ok: true, telefono: `+${d}` } : pedir;
  }
  if (d.startsWith("549") && d.length === 13) return { ok: true, telefono: `+${d}` };
  if (d.startsWith("54") && !d.startsWith("549") && d.length === 12) return { ok: true, telefono: `+549${d.slice(2)}` };
  // Área + número sin 0 ni 15: el área es 11 (AMBA) o empieza con 2 o 3. Un "15…" es el prefijo de celular, no un área.
  if (/^(11\d{8}|[23]\d{9})$/.test(d)) return { ok: true, telefono: `+549${d}` };
  return pedir;
}

// ---------------- Webhook ----------------
export interface EventoEstado { id: string; estado: "sent" | "delivered" | "read" | "failed"; evento: string; error: string | null }
export interface ResultadoWebhook { estados: EventoEstado[]; bajas: string[] }

const PALABRAS_BAJA = new Set(["BAJA", "STOP", "CANCELAR", "DETENER", "BASTA"]);
const MAX_EVENTOS = 200;

export function esPedidoDeBaja(texto: string): boolean {
  const t = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z ]/g, "").trim().toUpperCase();
  return PALABRAS_BAJA.has(t);
}

/** Extrae estados de entrega y pedidos de baja del JSON de Meta. Ignora todo lo que no reconoce. */
export function interpretarWebhook(payload: unknown): ResultadoWebhook {
  const out: ResultadoWebhook = { estados: [], bajas: [] };
  const entradas = (payload as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entradas)) return out;
  for (const e of entradas) {
    const cambios = (e as { changes?: unknown[] } | null)?.changes;
    if (!Array.isArray(cambios)) continue;
    for (const c of cambios) {
      const v = (c as { value?: Record<string, unknown> } | null)?.value ?? {};
      for (const s of Array.isArray(v.statuses) ? (v.statuses as Record<string, unknown>[]) : []) {
        const id = typeof s.id === "string" ? s.id : null;
        const estado = s.status;
        if (!id || id.length > 200 || (estado !== "sent" && estado !== "delivered" && estado !== "read" && estado !== "failed")) continue;
        const err = Array.isArray(s.errors) ? (s.errors[0] as { code?: number; title?: string } | undefined) : undefined;
        out.estados.push({ id, estado, evento: `${id}:${estado}`, error: err ? `${err.code ?? ""}: ${(err.title ?? "").slice(0, 150)}`.trim() : null });
      }
      for (const m of Array.isArray(v.messages) ? (v.messages as Record<string, unknown>[]) : []) {
        const texto = (m.text as { body?: unknown } | undefined)?.body;
        if (m.type === "text" && typeof texto === "string" && typeof m.from === "string" && /^\d{8,15}$/.test(m.from) && esPedidoDeBaja(texto)) out.bajas.push(m.from);
      }
    }
  }
  out.estados = out.estados.slice(0, MAX_EVENTOS);
  out.bajas = [...new Set(out.bajas)].slice(0, MAX_EVENTOS);
  return out;
}
