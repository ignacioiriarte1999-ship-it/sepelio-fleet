"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { motivo as motivoValido } from "@/lib/validacion";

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
  const m = motivoValido.safeParse(formData.get("motivo"));
  if (!m.success) fallar(RUTA, primerError(m.error));
  const supabase = await createClient();
  const { error } = await supabase.from("periodos_contables").update({ estado: "abierto", motivo: m.data }).eq("periodo", p);
  if (error) fallar(RUTA, mensajeDeError(error));
  revalidatePath(RUTA);
  exito(RUTA, `Período ${p.slice(0, 7)} reabierto`);
}
