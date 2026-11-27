import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Entrega un documento por URL firmada de 60 s. Todo pasa con la sesión del usuario:
 * si RLS no le deja ver el documento o el objeto, responde 404 (sin distinguir causas).
 */
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse("No encontrado", { status: 404 });

  const supabase = await createClient();
  const { data: doc } = await supabase.from("documentos").select("archivo_id").eq("id", id).maybeSingle();
  const archivoId = (doc as { archivo_id: string | null } | null)?.archivo_id;
  if (!archivoId) return new NextResponse("No encontrado", { status: 404 });

  const { data: arch } = await supabase.from("archivos").select("bucket,path,nombre_original").eq("id", archivoId).maybeSingle();
  const a = arch as { bucket: string; path: string; nombre_original: string | null } | null;
  if (!a) return new NextResponse("No encontrado", { status: 404 });

  const { data: firmada } = await supabase.storage.from(a.bucket).createSignedUrl(a.path, 60, { download: a.nombre_original ?? true });
  if (!firmada?.signedUrl) return new NextResponse("No encontrado", { status: 404 });

  const res = NextResponse.redirect(firmada.signedUrl, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
