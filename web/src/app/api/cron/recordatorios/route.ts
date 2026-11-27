import { NextResponse } from "next/server";
import { autorizadoCron } from "@/lib/cron";
import { emailEnv, whatsappEnv } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { despacharEnvios } from "@/modules/notificaciones/despacho";

export const dynamic = "force-dynamic";

/** Cron diario: genera recordatorios, emite notificaciones y despacha emails. Solo con CRON_SECRET. */
export async function GET(request: Request) {
  if (!autorizadoCron(request, process.env.CRON_SECRET)) return new NextResponse("No autorizado", { status: 401 });
  try {
    const supabase = createServiceClient();
    const g = await supabase.rpc("generar_recordatorios");
    if (g.error) throw new Error("generar_recordatorios: " + g.error.message);
    const e = await supabase.rpc("emitir_notificaciones");
    if (e.error) throw new Error("emitir_notificaciones: " + e.error.message);
    const envios = await despacharEnvios(supabase, { email: emailEnv(), whatsapp: whatsappEnv() });
    return NextResponse.json({ recordatorios_nuevos: g.data, notificaciones_nuevas: e.data, envios });
  } catch (err) {
    console.error("[cron/recordatorios]", err instanceof Error ? err.message : err);   // sin datos personales
    return NextResponse.json({ error: "falló la ejecución" }, { status: 500 });
  }
}
