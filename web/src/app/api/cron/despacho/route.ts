import { NextResponse } from "next/server";
import { autorizadoCron } from "@/lib/cron";
import { emailEnv, pushEnv, whatsappEnv } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { despacharEnvios } from "@/modules/notificaciones/despacho";

export const dynamic = "force-dynamic";

/**
 * Envíos pendientes y reintentos. Lo llama Supabase cada minuto (pg_cron) cuando hay notificaciones push en cola,
 * para que lleguen al celular enseguida. Acepta CRON_SECRET o DESPACHO_SECRET (este último vive también en Supabase).
 */
export async function GET(request: Request) {
  if (!autorizadoCron(request, process.env.CRON_SECRET) && !autorizadoCron(request, process.env.DESPACHO_SECRET)) {
    return new NextResponse("No autorizado", { status: 401 });
  }
  try {
    return NextResponse.json(await despacharEnvios(createServiceClient(), { email: emailEnv(), whatsapp: whatsappEnv(), push: pushEnv() }));
  } catch (err) {
    console.error("[cron/despacho]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "falló la ejecución" }, { status: 500 });
  }
}
