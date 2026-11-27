export interface OpcionesCookie { path?: string; domain?: string; maxAge?: number; expires?: Date; httpOnly?: boolean; secure?: boolean; sameSite?: "lax" | "strict" | "none" | boolean }

/**
 * Endurece las cookies de sesión: Secure en producción, SameSite=Lax (nunca "none") y Path=/.
 * No se fuerza HttpOnly porque el cliente del navegador de Supabase necesita leer la sesión (flujo de MFA);
 * la defensa contra robo por scripts es la CSP con nonce.
 */
export function endurecerCookie(o: OpcionesCookie | undefined, produccion = process.env.NODE_ENV === "production"): OpcionesCookie {
  const sameSite = o?.sameSite === "strict" ? "strict" : "lax";
  return { ...o, path: "/", sameSite, secure: produccion ? true : o?.secure };
}
