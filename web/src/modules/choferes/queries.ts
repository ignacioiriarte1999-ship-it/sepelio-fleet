import { createClient } from "@/lib/supabase/server";
import type { Chofer, ChoferDatosPersonales } from "@/types/database";

export interface UsuarioChofer { id: string; email: string; nombre: string | null; apellido: string | null }

/**
 * Usuarios activos con rol chofer que todavía no tienen ficha. Un usuario no puede estar en dos fichas.
 * `exceptoChofer` deja fuera del conteo a una ficha, para que al editarla su propio usuario siga elegible.
 * Solo admin los ve: RLS limita `perfiles` a admin y gerente.
 */
export async function usuariosSinFicha(exceptoChofer?: string): Promise<UsuarioChofer[]> {
  const supabase = await createClient();
  let enUsoQ = supabase.from("choferes").select("perfil_id").not("perfil_id", "is", null).is("anulado_at", null);
  if (exceptoChofer) enUsoQ = enUsoQ.neq("id", exceptoChofer);
  const [{ data: perfiles }, { data: ocupados }] = await Promise.all([
    supabase.from("perfiles").select("id,email,nombre,apellido").eq("rol", "chofer").eq("activo", true)
      .is("anulado_at", null).order("apellido").order("email"),
    enUsoQ,
  ]);
  const enUso = new Set((ocupados ?? []).map((o) => (o as { perfil_id: string }).perfil_id));
  return ((perfiles ?? []) as UsuarioChofer[]).filter((u) => !enUso.has(u.id));
}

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
