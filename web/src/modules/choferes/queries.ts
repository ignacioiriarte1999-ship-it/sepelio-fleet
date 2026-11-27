import { createClient } from "@/lib/supabase/server";
import type { Chofer, ChoferDatosPersonales } from "@/types/database";

const COLS = "id,perfil_id,legajo,nombre,apellido,estado,fecha_ingreso,licencia_categoria,licencia_numero,licencia_vencimiento,anulado_at";

export async function listarChoferes(): Promise<Chofer[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("choferes").select(COLS).is("anulado_at", null).order("apellido").order("nombre");
  return (data ?? []) as Chofer[];
}

export async function obtenerChofer(id: string): Promise<Chofer | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("choferes").select(COLS).eq("id", id).maybeSingle();
  return (data as Chofer | null) ?? null;
}

/** Devuelve null si no existe o si RLS no deja verlos (solo admin/gerente y el propio chofer). */
export async function obtenerDatosPersonales(choferId: string): Promise<ChoferDatosPersonales | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("choferes_datos_personales")
    .select("id,chofer_id,dni,cuil,domicilio,telefono,fecha_nacimiento").eq("chofer_id", choferId).is("anulado_at", null).maybeSingle();
  return (data as ChoferDatosPersonales | null) ?? null;
}
