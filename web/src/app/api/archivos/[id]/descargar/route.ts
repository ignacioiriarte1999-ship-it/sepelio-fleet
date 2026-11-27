import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Descarga de un archivo por URL firmada de 60 s, con la sesión del usuario (RLS decide). */
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse("No encontrado", { status: 404 });
  const supabase = await createClient();
  const { data: arch } = await supabase.from("archivos").select("bucket,path,nombre_original").eq("id", id).is("anulado_at", null).maybeSingle();
  const a = arch as { bucket: string; path: string; nombre_original: string | null } | null;
  if (!a) return new NextResponse("No encontrado", { status: 404 });
  const { data: firmada } = await supabase.storage.from(a.bucket).createSignedUrl(a.path, 60, { download: a.nombre_original ?? true });
  if (!firmada?.signedUrl) return new NextResponse("No encontrado", { status: 404 });
  const res = NextResponse.redirect(firmada.signedUrl, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
