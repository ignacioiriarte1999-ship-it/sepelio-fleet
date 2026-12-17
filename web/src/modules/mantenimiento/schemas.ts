import { z } from "zod";
import { enteroReq, fechaOpc, idOpc, positivoReq, textoOpc, textoReq } from "@/lib/validacion";

const monto = (nombre: string) =>
  z.string().trim().nullish().transform((v) => (v ? Number(v) : 0))
    .pipe(z.number(`${nombre} inválido`).min(0, `${nombre} no puede ser negativo`).max(1_000_000_000, `${nombre} excesivo`));

const fechaReq = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").refine((v) => !Number.isNaN(Date.parse(v)), "Fecha inválida");

export const ordenSchema = z.object({
  vehiculo_id: z.string().uuid("Elegí un vehículo"),
  tipo: z.enum(["preventivo", "correctivo"], "Tipo inválido"),
  fecha_ingreso: fechaReq,
  km: z.string().trim().nullish().transform((v) => (v ? v : null)).pipe(z.union([z.null(), enteroReq("El km")])),
  descripcion: textoReq("La descripción", 500),
  proveedor_id: idOpc,
  plan_id: idOpc,
  costo_mano_obra: monto("La mano de obra"),
  costo_repuestos: monto("Los repuestos"),
});

/**
 * Lo que se puede corregir de una orden ya cargada.
 *
 * Faltan a propósito vehiculo_id, fecha_ingreso y km: la base los declara inmutables
 * (t31_inmutable), porque el km de ingreso ya quedó registrado como lectura del odómetro y moverlo
 * reescribiría la historia del vehículo. Si alguno de esos tres está mal, la orden se anula y se
 * carga de nuevo. El estado y la fecha de egreso tampoco están: tienen su propio camino, cerrar o
 * cancelar la orden.
 */
export const ordenEdicionSchema = ordenSchema.pick({
  tipo: true, descripcion: true, proveedor_id: true, costo_mano_obra: true, costo_repuestos: true,
});

export const cierreSchema = z.object({
  fecha_egreso: fechaReq,
  costo_mano_obra: monto("La mano de obra"),
  costo_repuestos: monto("Los repuestos"),
});

export const itemSchema = z.object({
  concepto: textoReq("El concepto", 200),
  cantidad: positivoReq("La cantidad", 100000),
  precio_unitario: z.string().trim().min(1, "El precio es obligatorio").transform(Number)
    .pipe(z.number("Precio inválido").min(0, "Precio inválido").max(1_000_000_000, "Precio excesivo")),
});

export const planSchema = z
  .object({
    vehiculo_id: idOpc,
    tipo_vehiculo: z.enum(["funebre", "traslado", "camioneta", "administrativo"]).nullish().or(z.literal("")).transform((v) => v || null),
    tarea: textoReq("La tarea", 200),
    intervalo_km: z.string().trim().nullish().transform((v) => (v ? v : null)).pipe(z.union([z.null(), positivoReq("El intervalo en km", 1_000_000)])),
    intervalo_dias: z.string().trim().nullish().transform((v) => (v ? v : null)).pipe(z.union([z.null(), positivoReq("El intervalo en días", 36500)])),
  })
  .superRefine((d, ctx) => {
    if (!d.vehiculo_id && !d.tipo_vehiculo) ctx.addIssue({ code: "custom", message: "Elegí un vehículo o un tipo de vehículo" });
    if (d.intervalo_km === null && d.intervalo_dias === null) ctx.addIssue({ code: "custom", message: "Indicá un intervalo en km, en días o ambos" });
  });

export { textoOpc, fechaOpc };
