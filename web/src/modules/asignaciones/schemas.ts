import { z } from "zod";
import { instanteDesdeLocalAR } from "@/lib/fechas";
import { enteroReq, idOpc, textoOpc } from "@/lib/validacion";

export const TIPOS_ASIGNACION: [string, string][] = [
  ["servicio", "Servicio"], ["traslado", "Traslado"], ["administrativo", "Administrativo"], ["permanente", "Custodia permanente"],
];

const instante = z.string().transform((v, ctx) => {
  const iso = instanteDesdeLocalAR(v);
  if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha y hora inválidas" }); return z.NEVER; }
  return iso;
});
const instanteOpc = z.string().nullish().transform((v, ctx) => {
  if (!v) return null;
  const iso = instanteDesdeLocalAR(v);
  if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha de fin inválida" }); return z.NEVER; }
  return iso;
});

export const asignacionSchema = z
  .object({
    vehiculo_id: z.string().uuid("Elegí un vehículo"),
    chofer_id: z.string().uuid("Elegí un chofer"),
    tipo: z.enum(["servicio", "traslado", "administrativo", "permanente"], "Tipo inválido"),
    inicio: instante,
    fin: instanteOpc,
    servicio_id: idOpc,
    referencia_servicio: textoOpc(120),
    observaciones: textoOpc(500),
  })
  .superRefine((d, ctx) => {
    if (d.fin && d.fin <= d.inicio) ctx.addIssue({ code: "custom", path: ["fin"], message: "El fin debe ser posterior al inicio" });
  });

export const kmSchema = (campo: string) => z.object({ km: enteroReq(campo) });
export const iniciarSchema = kmSchema("El km de salida");
export const cerrarSchema = kmSchema("El km de llegada");
export const motivoSchema = z.object({ motivo: z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").max(300) });
