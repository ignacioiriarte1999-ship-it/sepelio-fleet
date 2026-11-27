"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exito, fallar, mensajeDeError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

const RUTA = "/configuracion/periodos";
const periodo = z.string().regex(/^\d{4}-\d{2}-01$/, "Período inválido");

export async function cerrarPeriodo(p: string) {
  await exigirRol("admin");
  if (!periodo.safeParse(p).success) fallar(RUTA, "Período inválido");
  const supabase = await createClient();
  const { error: e1 } = await supabase.from("periodos_contables").upsert({ periodo: p }, { onConflict: "periodo", ignoreDuplicates: true });
  if (e1) fallar(RUTA, mensajeDeError(e1));
  const { error } = await supabase.from("periodos_contables").update({ estado: "cerrado" }).eq("periodo", p);
  if (error) fallar(RUTA, mensajeDeError(error));
  revalidatePath(RUTA);
  exito(RUTA, `Período ${p.slice(0, 7)} cerrado: no admite nuevas cargas`);
}

export async function reabrirPeriodo(p: string, formData: FormData) {
  await exigirRol("admin");
  if (!periodo.safeParse(p).success) fallar(RUTA, "Período inválido");
  const motivo = z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").safeParse(formData.get("motivo"));
  if (!motivo.success) fallar(RUTA, motivo.error.issues[0]?.message ?? "Motivo inválido");
  const supabase = await createClient();
  const { error } = await supabase.from("periodos_contables").update({ estado: "abierto", motivo: motivo.data }).eq("periodo", p);
  if (error) fallar(RUTA, mensajeDeError(error));
  revalidatePath(RUTA);
  exito(RUTA, `Período ${p.slice(0, 7)} reabierto`);
}
