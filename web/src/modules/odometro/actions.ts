"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { anularRegistro } from "@/lib/anular";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { lecturaSchema } from "./schemas";

export async function registrarLecturaManual(vehiculoId: string, formData: FormData) {
  await exigirRol("admin", "operador");
  const ruta = `/vehiculos/${vehiculoId}`;
  if (!z.string().uuid().safeParse(vehiculoId).success) fallar("/vehiculos", "Identificador inválido");
  const p = lecturaSchema.safeParse(Object.fromEntries(formData));
  if (!p.success) fallar(ruta, primerError(p.error));
  const supabase = await createClient();
  const { error } = await supabase.from("lecturas_odometro").insert({ vehiculo_id: vehiculoId, km: p.data.km, fecha_hora: p.data.fecha_hora, origen: "manual" });
  if (error) fallar(ruta, mensajeDeError(error));
  revalidatePath(ruta);
  exito(ruta, "Lectura registrada");
}

/** Solo lecturas manuales y solo admin: las de carga/asignación se corrigen anulando el evento que las originó. */
export async function anularLectura(vehiculoId: string, lecturaId: string, formData: FormData) {
  return anularRegistro({ tabla: "lecturas_odometro", id: lecturaId, roles: ["admin"], formData,
    ruta: `/vehiculos/${vehiculoId}`, ok: "Lectura anulada", condiciones: { origen: "manual" },
    sinEfecto: "Solo se pueden anular lecturas manuales; las demás se corrigen anulando su carga o asignación." });
}
