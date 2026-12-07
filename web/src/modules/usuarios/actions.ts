"use server";
import { createClient as clienteSuelto } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exito, fallar, mensajeDeError, primerError } from "@/lib/acciones";
import { publicEnv } from "@/lib/env";
import { exigirRol, obtenerSesion } from "@/lib/sesion";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { errorAuth, leerAlta, leerCambio, leerEdicion, restablecerSchema } from "./schemas";

// La administración de cuentas de acceso (Supabase Auth) necesita service_role. Se usa SOLO acá,
// siempre después de comprobar en el servidor que quien pide es admin (o, para su propia contraseña,
// que es el usuario de la sesión). Los datos del perfil se guardan con la sesión del admin: RLS y los
// guardias de la base (p. ej. «siempre queda un admin activo») siguen aplicando.

const LISTA = "/configuracion/usuarios";
const BLOQUEO = "876000h";   // ~100 años: la cuenta desactivada no puede ni iniciar sesión

export async function crearUsuario(formData: FormData) {
  await exigirRol("admin");
  const ruta = `${LISTA}/nuevo`;
  const p = leerAlta(formData);
  if (!p.success) fallar(ruta, primerError(p.error));
  const { email, clave, nombre, apellido, rol, chofer_id } = p.data;

  const svc = createServiceClient();
  const { data, error } = await svc.auth.admin.createUser({
    email, password: clave, email_confirm: true, app_metadata: { debe_cambiar_clave: true },
  });
  if (error || !data.user) fallar(ruta, errorAuth(error?.message ?? "", error?.code));
  const id = data.user.id;

  // El alta de Auth crea el perfil inactivo y sin privilegios; acá se completa y se activa.
  const supabase = await createClient();
  const { error: e2 } = await supabase.from("perfiles").update({ nombre, apellido, rol, activo: true }).eq("id", id);
  if (e2) fallar(`${LISTA}/${id}`, `La cuenta se creó pero no se pudieron guardar sus datos: ${mensajeDeError(e2)}`);
  if (chofer_id) {
    const { error: e3 } = await supabase.from("choferes").update({ perfil_id: id }).eq("id", chofer_id);
    if (e3) fallar(`${LISTA}/${id}`, `La cuenta se creó, pero no se pudo vincular la ficha de chofer: ${mensajeDeError(e3)}`);
  }
  revalidatePath(LISTA);
  exito(`${LISTA}/${id}`, `Usuario creado. Pasale a ${nombre} su correo y la contraseña temporal: la va a cambiar al entrar.`);
}

export async function actualizarUsuario(id: string, formData: FormData) {
  const yo = await exigirRol("admin");
  const ruta = `${LISTA}/${id}`;
  if (!z.string().uuid().safeParse(id).success) fallar(LISTA, "Identificador inválido");
  const p = leerEdicion(formData);
  if (!p.success) fallar(ruta, primerError(p.error));
  if (id === yo.id && (!p.data.activo || p.data.rol !== "admin")) {
    fallar(ruta, "No podés quitarte el rol de administrador ni desactivar tu propia cuenta. Pedíselo a otro administrador.");
  }
  const supabase = await createClient();
  const { data: antes } = await supabase.from("perfiles").select("activo").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("perfiles").update(p.data).eq("id", id).select("id");
  if (error) fallar(ruta, mensajeDeError(error));
  if (!data?.length) fallar(ruta, "No se pudo actualizar el usuario.");

  // Desactivar también bloquea el inicio de sesión; reactivar lo libera.
  if (antes && (antes as { activo: boolean }).activo !== p.data.activo) {
    const { error: e2 } = await createServiceClient().auth.admin.updateUserById(id, { ban_duration: p.data.activo ? "none" : BLOQUEO });
    if (e2) console.error("[usuarios] no se pudo cambiar el bloqueo de acceso");   // sin datos personales
  }
  revalidatePath(LISTA);
  revalidatePath(ruta);
  exito(ruta, p.data.activo ? "Usuario actualizado" : "Usuario desactivado: ya no puede entrar a la aplicación.");
}

export async function restablecerClave(id: string, formData: FormData) {
  await exigirRol("admin");
  const ruta = `${LISTA}/${id}`;
  if (!z.string().uuid().safeParse(id).success) fallar(LISTA, "Identificador inválido");
  const p = restablecerSchema.safeParse({ clave: String(formData.get("clave") ?? "") });
  if (!p.success) fallar(ruta, primerError(p.error));
  const { error } = await createServiceClient().auth.admin.updateUserById(id, {
    password: p.data.clave, app_metadata: { debe_cambiar_clave: true },
  });
  if (error) fallar(ruta, errorAuth(error.message, error.code));
  exito(ruta, "Contraseña restablecida. Pasásela a la persona: la va a tener que cambiar al entrar.");
}

/** Cualquier usuario cambia su propia contraseña (obligatorio después de una contraseña temporal). */
export async function cambiarMiClave(formData: FormData) {
  const ruta = "/cuenta/clave";
  const s = await obtenerSesion();
  if (!s?.user.email) redirect("/login");
  const p = leerCambio(formData);
  if (!p.success) fallar(ruta, primerError(p.error));

  // Confirmar la contraseña actual con un cliente aparte, que no toca las cookies de la sesión.
  const env = publicEnv();
  const verificador = clienteSuelto(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: eActual } = await verificador.auth.signInWithPassword({ email: s.user.email, password: p.data.actual });
  if (eActual) fallar(ruta, "La contraseña actual no es correcta.");
  await verificador.auth.signOut({ scope: "local" });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: p.data.clave });
  if (error) fallar(ruta, errorAuth(error.message, error.code));
  if (s.debeCambiarClave) {
    const { error: e2 } = await createServiceClient().auth.admin.updateUserById(s.user.id, { app_metadata: { debe_cambiar_clave: false } });
    if (e2) fallar(ruta, "La contraseña se cambió, pero no se pudo registrar. Probá entrar de nuevo.");
    await supabase.auth.refreshSession();
  }
  exito(ruta, "Listo, tu contraseña quedó actualizada.");
}
