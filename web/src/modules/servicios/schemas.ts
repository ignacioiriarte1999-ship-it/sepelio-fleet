import { z } from "zod";
import { instanteLocalOpc, instanteLocalReq, textoOpc } from "@/lib/validacion";

export const TIPOS_SERVICIO: [string, string][] = [["inhumacion", "Inhumación"], ["cremacion", "Cremación"], ["traslado", "Traslado"], ["velatorio", "Velatorio"], ["otro", "Otro"]];
export const ESTADOS_SERVICIO = ["programado", "en_curso", "finalizado", "cancelado"] as const;
export const AVISO_PRIVACIDAD = "No escribas nombres de fallecidos ni de familiares: este sistema guarda solo datos operativos.";

const base = z.object({
  tipo: z.enum(["inhumacion", "cremacion", "traslado", "velatorio", "otro"], "Tipo inválido"),
  inicio: instanteLocalReq,
  fin: instanteLocalOpc,
  origen: textoOpc(200),
  destino: textoOpc(200),
  observaciones: textoOpc(500),
});
const finMayorAlInicio = (d: { inicio: string; fin: string | null }, ctx: z.RefinementCtx) => {
  if (d.fin && d.fin <= d.inicio) ctx.addIssue({ code: "custom", path: ["fin"], message: "El fin debe ser posterior al inicio" });
};

/** El número lo carga el usuario (es el que ya usan hoy), en mayúsculas y único entre los vigentes. */
export const servicioSchema = base.extend({
  numero: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{1,29}$/, "Número inválido: de 2 a 30 caracteres (letras, números, . _ / -)"),
}).superRefine(finMayorAlInicio);

/** El número no se edita (si fue un error, se anula el servicio y se carga de nuevo). */
export const servicioEdicionSchema = base.superRefine(finMayorAlInicio);

export const finalizarSchema = z.object({ fin: instanteLocalReq });
export const motivoSchema = z.object({ motivo: z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").max(300) });
