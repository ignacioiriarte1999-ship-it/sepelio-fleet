import { NextResponse } from "next/server";
import { whatsappWebhookEnv } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { firmaMetaValida, interpretarWebhook, tokenVerificacionValido } from "@/lib/whatsapp";
import { procesarWebhookWhatsApp } from "@/modules/notificaciones/webhook";

export const dynamic = "force-dynamic";
const MAX_BYTES = 1_000_000;

/** Verificación inicial del webhook (la pide Meta al suscribirlo). */
export async function GET(request: Request) {
  const cfg = whatsappWebhookEnv();
  if (!cfg) return new NextResponse("No configurado", { status: 503 });
  const q = new URL(request.url).searchParams;
  if (q.get("hub.mode") === "subscribe" && tokenVerificacionValido(q.get("hub.verify_token"), cfg.verifyToken)) {
    const reto = q.get("hub.challenge") ?? "";
    return new NextResponse(/^[\w-]{1,100}$/.test(reto) ? reto : "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Prohibido", { status: 403 });
}

/** Eventos de Meta. Sin firma HMAC válida no se procesa nada. */
export async function POST(request: Request) {
  const cfg = whatsappWebhookEnv();
  if (!cfg) return new NextResponse("No configurado", { status: 503 });
  const crudo = await request.text();
  if (crudo.length > MAX_BYTES) return new NextResponse("Demasiado grande", { status: 413 });
  if (!firmaMetaValida(crudo, request.headers.get("x-hub-signature-256"), cfg.appSecret)) return new NextResponse("Firma inválida", { status: 401 });
  let payload: unknown;
  try { payload = JSON.parse(crudo); } catch { return new NextResponse("JSON inválido", { status: 400 }); }
  const { estados, bajas } = interpretarWebhook(payload);
  if (estados.length === 0 && bajas.length === 0) return NextResponse.json({ ok: true, estados: 0, bajas: 0 });   // nada que aplicar: sin tocar la base
  try {
    const r = await procesarWebhookWhatsApp(createServiceClient(), payload);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    console.error("[webhooks/whatsapp]", err instanceof Error ? err.message : err);   // sin datos personales
    return new NextResponse("Error", { status: 500 });                                 // Meta reintentará; todo es idempotente
  }
}
