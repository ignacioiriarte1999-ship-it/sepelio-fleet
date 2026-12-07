import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { MFA_ACTIVO, requiereMfa, ROLES_CON_MFA } from "@/lib/mfa";
import type { Perfil, RolUsuario } from "@/types/database";

export const obtenerSesion = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id,email,nombre,apellido,rol,activo")
    .eq("id", data.user.id)
    .maybeSingle();
  const p = (perfil as Perfil | null) ?? null;
  // Segundo factor: la BD ya le niega todo a un admin/gerente sin aal2; acá se lo lleva a configurarlo/verificarlo.
  let mfaPendiente = false;
  if (MFA_ACTIVO && p?.activo && ROLES_CON_MFA.includes(p.rol)) {
    const [{ data: aal }, { data: oblig }] = await Promise.all([supabase.auth.mfa.getAuthenticatorAssuranceLevel(), supabase.rpc("mfa_obligatorio")]);
    mfaPendiente = requiereMfa(p.rol, aal?.currentLevel, oblig !== false);
  }
  // Contraseña temporal (la puso un admin al crear la cuenta o al restablecerla): hay que cambiarla antes de seguir.
  const debeCambiarClave = data.user.app_metadata?.debe_cambiar_clave === true;
  return { user: data.user, perfil: p, mfaPendiente, debeCambiarClave };
});

/** Exige sesión, cuenta activa y (opcional) uno de los roles. Devuelve el perfil. */
export async function exigirRol(...roles: RolUsuario[]): Promise<Perfil> {
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  if (!s.perfil?.activo) redirect("/sin-acceso");
  if (s.mfaPendiente) redirect("/mfa");
  if (s.debeCambiarClave) redirect("/cuenta/clave");
  if (roles.length > 0 && !roles.includes(s.perfil.rol)) redirect("/sin-acceso?motivo=rol");
  return s.perfil;
}

/** Id de la ficha de chofer del usuario logueado (RLS: solo ve la propia). */
export async function obtenerMiChoferId(): Promise<string | null> {
  const s = await obtenerSesion();
  if (!s) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("choferes").select("id").eq("perfil_id", s.user.id).is("anulado_at", null).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}
