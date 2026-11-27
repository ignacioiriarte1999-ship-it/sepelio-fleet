import type { RolUsuario } from "@/types/database";

export const ROLES_CON_MFA: RolUsuario[] = ["admin", "gerente"];

/** ¿Hay que pasar por la pantalla de segundo factor? (espejo de public.mi_rol(): la BD lo impone igual). */
export function requiereMfa(rol: RolUsuario | undefined, nivel: string | null | undefined, obligatorio: boolean): boolean {
  return obligatorio && rol !== undefined && ROLES_CON_MFA.includes(rol) && nivel !== "aal2";
}
