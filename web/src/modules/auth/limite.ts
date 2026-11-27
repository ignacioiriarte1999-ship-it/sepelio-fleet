import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const MAX_POR_CORREO = 5;
export const MAX_POR_IP = 20;

const hash = (x: string) => createHash("sha256").update(x).digest("hex");
/** Claves anonimizadas: la base nunca recibe correos ni IPs en claro. El correo se normaliza (mayúsculas/espacios). */
export const claveCorreo = (email: string) => hash(`sf:correo:${email.trim().toLowerCase()}`);
export const claveIp = (ip: string) => hash(`sf:ip:${ip}`);

/** IP del cliente según el proxy de la plataforma. Cualquier valor raro se agrupa como «desconocida». */
export function ipDe(h: { get(n: string): string | null }): string {
  const crudo = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "";
  const ip = crudo.trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : "desconocida";
}

export function minutosRestantes(hasta: string | Date, ahora = new Date()): number {
  return Math.max(1, Math.ceil((new Date(hasta).getTime() - ahora.getTime()) / 60000));
}

/** Devuelve cuántos minutos faltan si alguna de las claves está bloqueada, o null si puede intentar. Falla abierto ante error de BD. */
export async function bloqueoVigente(svc: SupabaseClient, claves: string[], ahora = new Date()): Promise<number | null> {
  let max: number | null = null;
  for (const c of claves) {
    const { data, error } = await svc.rpc("login_estado", { p_clave: c });
    if (error) { console.error("[login] login_estado:", error.message); continue; }
    if (data) max = Math.max(max ?? 0, minutosRestantes(data as string, ahora));
  }
  return max;
}

export async function registrarFallo(svc: SupabaseClient, correo: string, ip: string): Promise<void> {
  for (const [clave, max] of [[claveCorreo(correo), MAX_POR_CORREO], [claveIp(ip), MAX_POR_IP]] as const) {
    const { error } = await svc.rpc("login_fallo", { p_clave: clave, p_max: max, p_ventana_min: 15, p_bloqueo_min: 15 });
    if (error) console.error("[login] login_fallo:", error.message);
  }
}

export async function registrarExito(svc: SupabaseClient, correo: string): Promise<void> {
  const { error } = await svc.rpc("login_ok", { p_clave: claveCorreo(correo) });
  if (error) console.error("[login] login_ok:", error.message);
}
