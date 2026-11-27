import { NextResponse } from "next/server";
import { autorizadoCron } from "@/lib/cron";
import { emailEnv, whatsappEnv } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { despacharEnvios } from "@/modules/notificaciones/despacho";

export const dynamic = "force-dynamic";

/** Reintentos y envíos pendientes (conviene correrlo cada 10–15 minutos). Solo con CRON_SECRET. */
export async function GET(request: Request) {
  if (!autorizadoCron(request, process.env.CRON_SECRET)) return new NextResponse("No autorizado", { status: 401 });
  try {
    return NextResponse.json(await despacharEnvios(createServiceClient(), { email: emailEnv(), whatsapp: whatsappEnv() }));
  } catch (err) {
    console.error("[cron/despacho]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "falló la ejecución" }, { status: 500 });
  }
}
