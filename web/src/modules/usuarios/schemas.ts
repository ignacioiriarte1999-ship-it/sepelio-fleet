import { z } from "zod";
import type { RolUsuario } from "@/types/database";

/** Roles en el orden en que se ofrecen, con lo que puede hacer cada uno (para ayudar a elegir). */
export const ROLES: [RolUsuario, string, string][] = [
  ["operador", "Operador", "Carga y administra la operación diaria: servicios, asignaciones, combustible, novedades y gastos."],
  ["chofer", "Chofer", "Ve sus asignaciones y carga combustible y novedades de sus vehículos."],
  ["gerente", "Gerente", "Ve toda la operación, aprueba gastos y consulta informes."],
  ["consulta", "Consulta", "Solo mira: no puede cargar ni modificar nada."],
  ["admin", "Administrador", "Todo lo anterior, más usuarios y configuración."],
];
export const nombreRol = (r: string) => ROLES.find(([v]) => v === r)?.[1] ?? r;

const rol = z.enum(["admin", "gerente", "operador", "chofer", "consulta"], "Elegí un rol");
const texto = (campo: string) => z.string().trim().min(1, `Completá ${campo}`).max(80, `Revisá ${campo}: es demasiado largo`);

/** Mínimo 10 caracteres, con al menos una letra y un número. */
export const clave = z.string()
  .min(10, "La contraseña tiene que tener al menos 10 caracteres")
  .max(72, "La contraseña es demasiado larga (máximo 72 caracteres)")
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), "La contraseña tiene que tener letras y números");

export const altaSchema = z.object({
  email: z.string().trim().toLowerCase().email("Correo inválido"),
  nombre: texto("el nombre"),
  apellido: texto("el apellido"),
  rol,
  clave,
  chofer_id: z.string().trim().transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), z.string().uuid("Ficha de chofer inválida")])),
}).refine((d) => d.chofer_id === null || d.rol === "chofer", { message: "Solo un usuario con rol Chofer se vincula a una ficha de chofer", path: ["chofer_id"] });

export const edicionSchema = z.object({
  nombre: texto("el nombre"),
  apellido: texto("el apellido"),
  rol,
  activo: z.boolean(),
});

export const restablecerSchema = z.object({ clave });

export const cambioSchema = z.object({
  actual: z.string().min(1, "Ingresá tu contraseña actual"),
  clave,
  repetir: z.string(),
}).refine((d) => d.clave === d.repetir, { message: "Las dos contraseñas nuevas no coinciden", path: ["repetir"] })
  .refine((d) => d.clave !== d.actual, { message: "La contraseña nueva tiene que ser distinta de la actual", path: ["clave"] });

const campo = (f: FormData, k: string) => String(f.get(k) ?? "");

export const leerAlta = (f: FormData) => altaSchema.safeParse({
  email: campo(f, "email"), nombre: campo(f, "nombre"), apellido: campo(f, "apellido"), rol: campo(f, "rol"), clave: campo(f, "clave"), chofer_id: campo(f, "chofer_id"),
});
export const leerEdicion = (f: FormData) => edicionSchema.safeParse({
  nombre: campo(f, "nombre"), apellido: campo(f, "apellido"), rol: campo(f, "rol"), activo: f.get("activo") === "on",
});
export const leerCambio = (f: FormData) => cambioSchema.safeParse({ actual: campo(f, "actual"), clave: campo(f, "clave"), repetir: campo(f, "repetir") });

/** Traduce los errores de Supabase Auth que puede ver un admin al crear o cambiar contraseñas. */
export function errorAuth(mensaje: string, codigo?: string): string {
  if (codigo === "email_exists" || /already (been )?registered|already exists/i.test(mensaje)) return "Ya existe un usuario con ese correo.";
  if (codigo === "weak_password" || /password/i.test(mensaje) && /weak|short|least|characters/i.test(mensaje)) return "Supabase rechazó la contraseña por débil: probá con una más larga y variada.";
  if (codigo === "same_password" || /different from the old/i.test(mensaje)) return "La contraseña nueva tiene que ser distinta de la actual.";
  if (/invalid.*email/i.test(mensaje)) return "Correo inválido.";
  return "No se pudo completar la operación en el sistema de acceso. Probá de nuevo en un momento.";
}
