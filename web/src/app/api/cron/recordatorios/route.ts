import { NextResponse } from "next/server";
import { autorizadoCron } from "@/lib/cron";
import { emailEnv, pushEnv, whatsappEnv } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/server";
import { despacharEnvios } from "@/modules/notificaciones/despacho";

export const dynamic = "force-dynamic";

/** Cron diario: genera recordatorios y alertas, emite notificaciones y despacha emails. Solo con CRON_SECRET. */
export async function GET(request: Request) {
  if (!autorizadoCron(request, process.env.CRON_SECRET)) return new NextResponse("No autorizado", { status: 401 });
  try {
    const supabase = createServiceClient();
    const g = await supabase.rpc("generar_recordatorios");
    if (g.error) throw new Error("generar_recordatorios: " + g.error.message);
    const e = await supabase.rpc("emitir_notificaciones");
    if (e.error) throw new Error("emitir_notificaciones: " + e.error.message);
    // Alertas operativas del día: servicios sin vehículo, asignaciones sin cerrar, taller demorado, km sin cargar, multas.
    const a = await supabase.rpc("generar_alertas");
    if (a.error) throw new Error("generar_alertas: " + a.error.message);
    const envios = await despacharEnvios(supabase, { email: emailEnv(), whatsapp: whatsappEnv(), push: pushEnv() });
    return NextResponse.json({ recordatorios_nuevos: g.data, notificaciones_nuevas: e.data, alertas_nuevas: a.data, envios });
  } catch (err) {
    console.error("[cron/recordatorios]", err instanceof Error ? err.message : err);   // sin datos personales
    return NextResponse.json({ error: "falló la ejecución" }, { status: 500 });
  }
}
