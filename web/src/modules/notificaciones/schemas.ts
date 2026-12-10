import { z } from "zod";

const ROLES = ["admin", "gerente", "operador", "chofer", "consulta"] as const;

/** "30, 15,7 ,1,0" → [0,1,7,15,30] (únicos, ordenados, 0–365). */
export function parsearDias(v: string): number[] | null {
  const partes = v.split(",").map((x) => x.trim()).filter((x) => x !== "");
  if (partes.length === 0) return null;
  const nums = partes.map((x) => (/^\d{1,3}$/.test(x) ? Number(x) : NaN));
  if (nums.some((n) => Number.isNaN(n) || n > 365)) return null;
  return [...new Set(nums)].sort((a, b) => a - b);
}

export const reglaSchema = z.object({
  anticipaciones: z.string().transform((v, ctx) => {
    const d = parsearDias(v);
    if (!d) { ctx.addIssue({ code: "custom", message: "Anticipaciones inválidas: usá días separados por coma, de 0 a 365 (ej. 30,15,7,1,0)" }); return z.NEVER; }
    return d;
  }),
  anticipacion_km: z.string().trim().nullish().transform((v) => (v ? v : null))
    .pipe(z.union([z.null(), z.string().transform(Number).pipe(z.number("Anticipación en km inválida").int("Anticipación en km inválida").min(1, "Anticipación en km inválida").max(1_000_000, "Anticipación en km excesiva"))])),
  roles: z.array(z.enum(ROLES, "Rol inválido")).min(1, "Elegí al menos un rol destinatario"),
  email: z.boolean(),
  whatsapp: z.boolean(),
  activa: z.boolean(),
});

export function leerRegla(form: FormData) {
  return reglaSchema.safeParse({
    anticipaciones: String(form.get("anticipaciones") ?? ""),
    anticipacion_km: form.get("anticipacion_km"),
    roles: form.getAll("roles").map(String),
    email: form.get("email") === "on",
    whatsapp: form.get("whatsapp") === "on",
    activa: form.get("activa") === "on",
  });
}

export const preferenciasSchema = z.object({ email: z.boolean() });

const b64url = /^[A-Za-z0-9_-]+=*$/;
/** Suscripción que entrega el navegador (PushSubscription.toJSON()) más una descripción del dispositivo. */
export const suscripcionPushSchema = z.object({
  endpoint: z.string().url("Suscripción inválida").max(1000, "Suscripción inválida").refine((v) => v.startsWith("https://"), "Suscripción inválida"),
  keys: z.object({
    p256dh: z.string().regex(b64url, "Suscripción inválida").min(20, "Suscripción inválida").max(200, "Suscripción inválida"),
    auth: z.string().regex(b64url, "Suscripción inválida").min(8, "Suscripción inválida").max(100, "Suscripción inválida"),
  }),
  dispositivo: z.string().trim().max(120).nullish(),
});
