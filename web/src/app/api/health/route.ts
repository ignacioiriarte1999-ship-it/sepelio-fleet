import { NextResponse } from "next/server";
import { estadoConfiguracion } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Estado de la infraestructura. No expone valores ni secretos. */
export async function GET() {
  const cfg = estadoConfiguracion();
  let supabase: "no_configurado" | "ok" | "error" = "no_configurado";
  if (cfg.supabasePublico) {
    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" },
        cache: "no-store",
      });
      supabase = r.ok ? "ok" : "error";
    } catch {
      supabase = "error";
    }
  }
  return NextResponse.json({ app: "ok", supabase, configuracion: cfg }, { status: supabase === "error" ? 503 : 200 });
}
