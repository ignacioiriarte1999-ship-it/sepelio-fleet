import { fila, filas } from "@/lib/lectura";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import type { Perfil } from "@/types/database";

export interface UsuarioFila extends Perfil { ultimo_ingreso: string | null; debe_cambiar_clave: boolean }

/** Datos de acceso (último ingreso, contraseña temporal pendiente). Solo para pantallas de admin. */
async function datosDeAcceso(): Promise<Map<string, { ultimo: string | null; temporal: boolean }>> {
  const mapa = new Map<string, { ultimo: string | null; temporal: boolean }>();
  // Esto decora la lista; la lista en sí es correcta sin esto. Por eso, a diferencia de las
  // consultas a la base, acá no se corta: se registra y las columnas de acceso quedan vacías.
  // (El portal del entorno local no implementa esta API, y la pantalla tiene que seguir siendo usable.)
  const r = await createServiceClient().auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (r.error) console.error("[usuarios] datos de acceso:", r.error.message);
  for (const u of r.data.users) mapa.set(u.id, { ultimo: u.last_sign_in_at ?? null, temporal: u.app_metadata?.debe_cambiar_clave === true });
  return mapa;
}

export async function listarUsuarios(): Promise<UsuarioFila[]> {
  const supabase = await createClient();
  const [perfiles, acceso] = await Promise.all([
    supabase.from("perfiles").select("id,email,nombre,apellido,rol,activo").is("anulado_at", null).order("activo", { ascending: false }).order("apellido").order("email"),
    datosDeAcceso(),
  ]);
  return (filas(perfiles, "los usuarios") as Perfil[]).map((p) => ({ ...p, ultimo_ingreso: acceso.get(p.id)?.ultimo ?? null, debe_cambiar_clave: acceso.get(p.id)?.temporal ?? false }));
}

export async function obtenerUsuario(id: string): Promise<(UsuarioFila & { chofer: { id: string; nombre: string; apellido: string } | null }) | null> {
  const supabase = await createClient();
  const data = fila(await supabase.from("perfiles").select("id,email,nombre,apellido,rol,activo").eq("id", id).is("anulado_at", null).maybeSingle(), "el usuario");
  if (!data) return null;
  const [rChofer, rAcceso] = await Promise.all([
    supabase.from("choferes").select("id,nombre,apellido").eq("perfil_id", id).is("anulado_at", null).maybeSingle(),
    createServiceClient().auth.admin.getUserById(id),
  ]);
  const ch = fila(rChofer, "la ficha de chofer del usuario");
  if (rAcceso.error) console.error("[usuarios] acceso del usuario:", rAcceso.error.message); // ver datosDeAcceso
  const u = rAcceso.data;
  return {
    ...(data as Perfil),
    ultimo_ingreso: u?.user?.last_sign_in_at ?? null,
    debe_cambiar_clave: u?.user?.app_metadata?.debe_cambiar_clave === true,
    chofer: (ch as { id: string; nombre: string; apellido: string } | null) ?? null,
  };
}

/** Fichas de chofer que todavía no tienen usuario (para vincular al crear uno). */
export async function choferesSinUsuario(): Promise<{ id: string; nombre: string; apellido: string }[]> {
  const supabase = await createClient();
  return filas(await supabase.from("choferes").select("id,nombre,apellido").is("perfil_id", null).is("anulado_at", null).neq("estado", "baja").order("apellido"), "los choferes sin usuario") as { id: string; nombre: string; apellido: string }[];
}
