import type { RolUsuario } from "@/types/database";

export const ROLES_CON_MFA: RolUsuario[] = ["admin", "gerente"];

/**
 * Pantalla de segundo factor (/mfa) APAGADA por ahora: nadie es enviado ahí y la ruta redirige al tablero.
 * Para reactivarla: poner true acá Y en la base `update configuracion set valor='true' where clave='mfa_obligatorio'`.
 * Ojo: si la base tiene mfa_obligatorio = true con esto en false, admin y gerente entran pero la base no les muestra datos.
 */
export const MFA_ACTIVO = false;

/** ¿Hay que pasar por la pantalla de segundo factor? (espejo de public.mi_rol(): la BD lo impone igual). */
export function requiereMfa(rol: RolUsuario | undefined, nivel: string | null | undefined, obligatorio: boolean): boolean {
  return obligatorio && rol !== undefined && ROLES_CON_MFA.includes(rol) && nivel !== "aal2";
}
