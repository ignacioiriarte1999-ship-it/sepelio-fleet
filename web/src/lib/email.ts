export interface ConfigEmail { apiKey: string; from: string; appUrl: string }
export interface MensajeEmail { para: string; asunto: string; texto: string; html: string; idempotencia: string }
export type ResultadoEnvio = { ok: true; id: string } | { ok: false; error: string; reintentable: boolean };

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * Arma el correo. El enlace solo se acepta si es una ruta interna (empieza con "/"): nunca URLs externas.
 * Asunto: «Aviso: <título>», con «[URGENTE] » al frente si el aviso es urgente (vence hoy / vencido).
 */
export function construirEmail(
  n: { titulo: string; cuerpo: string | null; link: string | null; urgente?: boolean },
  appUrl: string,
): Pick<MensajeEmail, "asunto" | "texto" | "html"> {
  const base = appUrl.replace(/\/+$/, "");
  const enlace = n.link && /^\/(?!\/)/.test(n.link) ? base + n.link : base;
  const cuerpo = n.cuerpo ?? "";
  const pie = "Recibís este aviso por tu usuario en SEPELIO FLEET. Podés desactivar el correo en Avisos → Preferencias.";
  return {
    asunto: `${n.urgente ? "[URGENTE] " : ""}Aviso: ${n.titulo}`.slice(0, 200),
    texto: `${n.urgente ? "URGENTE\n\n" : ""}${cuerpo}\n\nAbrir en SEPELIO FLEET: ${enlace}\n\n—\n${pie}\n`,
    html:
      (n.urgente ? `<p style="color:#b00020;font-weight:bold;margin:0 0 8px">URGENTE</p>` : "") +
      `<p><strong>${escapar(n.titulo)}</strong></p><p>${escapar(cuerpo)}</p>` +
      `<p><a href="${escapar(enlace)}">Abrir en SEPELIO FLEET</a></p>` +
      `<hr><p style="color:#666;font-size:12px">${escapar(pie)}</p>`,
  };
}

/** Envía por la API de Resend. La clave de idempotencia (id del envío) evita duplicados si hay que reintentar. */
export async function enviarEmail(m: MensajeEmail, cfg: ConfigEmail, fetchFn: typeof fetch = fetch): Promise<ResultadoEnvio> {
  try {
    const r = await fetchFn("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": m.idempotencia },
      body: JSON.stringify({ from: cfg.from, to: [m.para], subject: m.asunto, text: m.texto, html: m.html }),
    });
    if (r.ok) {
      const j = (await r.json().catch(() => ({}))) as { id?: string };
      return { ok: true, id: j.id ?? "sin-id" };
    }
    const detalle = (await r.text().catch(() => "")).slice(0, 200);
    return { ok: false, error: `HTTP ${r.status} ${detalle}`.trim(), reintentable: r.status === 429 || r.status >= 500 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "error de red", reintentable: true };
  }
}
