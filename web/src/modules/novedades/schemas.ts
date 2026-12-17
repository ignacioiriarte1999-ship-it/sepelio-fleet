import { z } from "zod";
import { instanteDesdeLocalAR } from "@/lib/fechas";
import { enteroReq, fechaOpc, idOpc, textoOpc, textoReq } from "@/lib/validacion";

export const TIPOS_NOVEDAD: [string, string][] = [["falla", "Falla"], ["siniestro", "Siniestro"], ["multa", "Multa"], ["incidente", "Incidente"], ["observacion", "Observación"]];
export const SEVERIDADES: [string, string][] = [["baja", "Baja"], ["media", "Media"], ["alta", "Alta"], ["critica", "Crítica"]];
export const ESTADOS_NOVEDAD = ["abierta", "en_proceso", "resuelta", "cerrada"] as const;

/**
 * Lo que se puede corregir de una novedad ya cargada.
 *
 * Faltan a propósito vehiculo_id, fecha_hora y km: la base los declara inmutables
 * (t31_inmutable), porque el km ya quedó registrado como lectura del odómetro del vehículo. Si
 * alguno de esos tres está mal, la novedad se anula y se carga de nuevo. El estado y la resolución
 * tampoco están: tienen su propio camino, el cambio de estado, que además deja rastro en el historial.
 */
export const novedadEdicionSchema = z.object({
  chofer_id: idOpc,
  tipo: z.enum(["falla", "siniestro", "multa", "incidente", "observacion"], "Tipo inválido"),
  severidad: z.enum(["baja", "media", "alta", "critica"], "Severidad inválida"),
  descripcion: textoReq("La descripción", 1000),
  monto: z.string().trim().nullish().transform((v) => (v ? Number(v) : null))
    .pipe(z.number("Monto inválido").min(0, "El monto no puede ser negativo").max(1_000_000_000, "Monto excesivo").nullable()),
  vencimiento_pago: fechaOpc,
});

export const novedadSchema = z.object({
  vehiculo_id: z.string().uuid("Elegí un vehículo"),
  chofer_id: idOpc,
  tipo: z.enum(["falla", "siniestro", "multa", "incidente", "observacion"], "Tipo inválido"),
  severidad: z.enum(["baja", "media", "alta", "critica"], "Severidad inválida"),
  fecha_hora: z.string().transform((v, ctx) => {
    const iso = instanteDesdeLocalAR(v);
    if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha y hora inválidas" }); return z.NEVER; }
    return iso;
  }),
  km: z.string().trim().nullish().transform((v) => (v ? v : null)).pipe(z.union([z.null(), enteroReq("El km")])),
  descripcion: textoReq("La descripción", 1000),
  monto: z.string().trim().nullish().transform((v) => (v ? Number(v) : null))
    .pipe(z.number("Monto inválido").min(0, "El monto no puede ser negativo").max(1_000_000_000, "Monto excesivo").nullable()),
  vencimiento_pago: fechaOpc,
}).superRefine((d, ctx) => {
  if (new Date(d.fecha_hora).getTime() > Date.now() + 5 * 60_000)
    ctx.addIssue({ code: "custom", path: ["fecha_hora"], message: "La fecha no puede ser futura" });
});

export const cambioEstadoSchema = z.object({
  estado: z.enum(ESTADOS_NOVEDAD, "Estado inválido"),
  resolucion: textoOpc(1000),
}).superRefine((d, ctx) => {
  if ((d.estado === "resuelta" || d.estado === "cerrada") && !d.resolucion)
    ctx.addIssue({ code: "custom", path: ["resolucion"], message: "Para resolver o cerrar hay que describir la resolución" });
});
