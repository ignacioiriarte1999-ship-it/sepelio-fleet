import { z } from "zod";
import { instanteDesdeLocalAR } from "@/lib/fechas";

/** Texto opcional: "" → null. */
export const textoOpc = (max = 200) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`).nullish().transform((v) => (v ? v : null));

export const textoReq = (nombre: string, max = 200) =>
  z.string().trim().min(1, `${nombre} es obligatorio`).max(max, `${nombre}: máximo ${max} caracteres`);

/** Entero opcional desde un input de formulario. */
export const enteroOpc = z
  .string()
  .trim()
  .nullish()
  .transform((v, ctx) => {
    if (v == null || v === "") return null;
    const n = Number(v);
    if (!Number.isInteger(n)) { ctx.addIssue({ code: "custom", message: "Debe ser un número entero" }); return z.NEVER; }
    return n;
  });

/** Fecha opcional AAAA-MM-DD. */
export const fechaOpc = z
  .string()
  .trim()
  .nullish()
  .transform((v, ctx) => {
    if (v == null || v === "") return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
      ctx.addIssue({ code: "custom", message: "Fecha inválida" });
      return z.NEVER;
    }
    return v;
  });

export const soloDigitos = (v: string) => v.replace(/\D/g, "");

/** Valida un CUIT/CUIL argentino (11 dígitos con dígito verificador módulo 11). */
export function cuitValido(valor: string): boolean {
  const d = soloDigitos(valor);
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((acc, p, i) => acc + p * Number(d[i]), 0);
  let dv = 11 - (suma % 11);
  if (dv === 11) dv = 0;
  if (dv === 10) dv = 9;
  return dv === Number(d[10]);
}

export const PATENTE = /^([A-Z]{3}[0-9]{3}|[A-Z]{2}[0-9]{3}[A-Z]{2})$/;

export const idOpc = z.string().trim().nullish().transform((v) => (v ? v : null))
  .refine((v) => v === null || z.string().uuid().safeParse(v).success, "Identificador inválido");

export const checkbox = z.string().nullish().transform((v) => v === "on");

/**
 * Motivo de una anulación o de una corrección. La base exige lo mismo (mínimo 5 caracteres),
 * así que esto solo adelanta el mensaje: la autoridad sigue siendo el trigger.
 */
const EXPLICAR = "Indicá un motivo (mínimo 5 caracteres)";
export const motivo = z.string(EXPLICAR).trim().min(5, EXPLICAR).max(300, "El motivo no puede superar los 300 caracteres");
/** Para formularios que se validan enteros con `Object.fromEntries(formData)`. */
export const motivoSchema = z.object({ motivo });

/**
 * Números de formularios. OJO: z.coerce.number() convierte "" en 0 y dejaría pasar un campo vacío;
 * por eso se exige texto no vacío antes de convertir.
 */
export const enteroReq = (nombre: string, min = 0) =>
  z.string(`${nombre} es obligatorio`).trim().min(1, `${nombre} es obligatorio`).transform(Number)
    .pipe(z.number(`${nombre} inválido`).int(`${nombre} debe ser un número entero`).min(min, `${nombre} inválido`));

export const positivoReq = (nombre: string, max = 1_000_000_000) =>
  z.string(`${nombre} es obligatorio`).trim().min(1, `${nombre} es obligatorio`).transform(Number)
    .pipe(z.number(`${nombre} inválido`).positive(`${nombre} debe ser mayor a 0`).max(max, `${nombre} excesivo`));

/** Como positivoReq, pero vacío o ausente (campo oculto) es null. */
export const positivoOpc = (nombre: string, max = 1_000_000_000) =>
  z.preprocess((v) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v), positivoReq(nombre, max).nullable());

/** Fecha y hora de un <input type="datetime-local"> (hora argentina) → instante ISO. */
export const instanteLocalReq = z.string().transform((v, ctx) => {
  const iso = instanteDesdeLocalAR(v);
  if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha y hora inválidas" }); return z.NEVER; }
  return iso;
});
export const instanteLocalOpc = z.string().nullish().transform((v, ctx) => {
  if (!v) return null;
  const iso = instanteDesdeLocalAR(v);
  if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha de fin inválida" }); return z.NEVER; }
  return iso;
});
