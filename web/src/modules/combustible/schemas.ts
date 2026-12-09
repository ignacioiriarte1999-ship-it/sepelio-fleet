import { z } from "zod";
import { instanteDesdeLocalAR } from "@/lib/fechas";
import { checkbox, enteroReq, idOpc, positivoReq, textoOpc } from "@/lib/validacion";

export const MEDIOS_PAGO: [string, string][] = [
  ["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["cuenta_corriente", "Cuenta corriente"], ["transferencia", "Transferencia"], ["otro", "Otro"],
];

/** El GNC se mide en m³; nafta y gasoil en litros (la columna se llama litros para los tres). */
export const unidad = (combustible: string | null | undefined) => (combustible === "gnc" ? "m³" : "L");

export const cargaSchema = z
  .object({
    vehiculo_id: z.string().uuid("Elegí un vehículo"),
    chofer_id: idOpc,
    fecha_hora: z.string().transform((v, ctx) => {
      const iso = instanteDesdeLocalAR(v);
      if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha y hora inválidas" }); return z.NEVER; }
      return iso;
    }),
    litros: positivoReq("La cantidad cargada", 999),
    combustible: z.enum(["nafta", "gasoil", "gnc"], "Combustible inválido").nullish().or(z.literal("")).transform((v) => v || null),
    importe_total: positivoReq("El importe"),
    km: enteroReq("El kilometraje"),
    tanque_lleno: checkbox,
    proveedor_id: idOpc,
    medio_pago: z.enum(["efectivo", "tarjeta", "cuenta_corriente", "transferencia", "otro"]).nullish().or(z.literal("")).transform((v) => v || null),
    nro_comprobante: textoOpc(40),
    id_cliente: z.string().uuid().nullish().transform((v) => v ?? null),
  })
  .superRefine((d, ctx) => {
    if (new Date(d.fecha_hora).getTime() > Date.now() + 5 * 60_000)
      ctx.addIssue({ code: "custom", path: ["fecha_hora"], message: "La fecha de la carga no puede ser futura" });
  })
  .transform((d) => ({ ...d, precio_litro: Math.round((d.importe_total / d.litros) * 100) / 100 }));

export const motivoSchema = z.object({ motivo: z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").max(300) });
