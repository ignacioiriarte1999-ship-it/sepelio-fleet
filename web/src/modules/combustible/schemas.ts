import { z } from "zod";
import { instanteDesdeLocalAR } from "@/lib/fechas";
import { checkbox, enteroOpc, idOpc, positivoReq, textoOpc } from "@/lib/validacion";

export const MEDIOS_PAGO: [string, string][] = [
  ["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["cuenta_corriente", "Cuenta corriente"], ["transferencia", "Transferencia"], ["otro", "Otro"],
];

/** El GNC se mide en m³; nafta y gasoil en litros (la columna se llama litros para los tres). */
export const unidad = (combustible: string | null | undefined) => (combustible === "gnc" ? "m³" : "L");

/**
 * Lo poco que se puede corregir de una carga ya registrada.
 *
 * La base declara inmutables vehiculo_id, chofer_id, fecha_hora, litros, precio_litro,
 * importe_total, km y combustible (t31_inmutable): el km ya quedó registrado como lectura del
 * odómetro, y los demás son el hecho mismo del consumo, que los informes ya contaron. Si alguno
 * está mal, la carga se anula y se carga de nuevo. Queda lo administrativo: quién la vendió, cómo
 * se pagó, con qué comprobante y si llenó el tanque.
 */
export const cargaEdicionSchema = z.object({
  proveedor_id: idOpc,
  medio_pago: z.enum(["efectivo", "tarjeta", "cuenta_corriente", "transferencia", "otro"]).nullish().or(z.literal("")).transform((v) => v || null),
  nro_comprobante: textoOpc(40),
  tanque_lleno: checkbox,
});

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
    // Opcional a propósito: si no se sabe, es mejor no registrar odómetro que inventar uno. Sin
    // kilometraje la carga entra igual y el vehículo no mueve su serie (ver 20270123000100).
    // Opcional no es «cualquier cosa»: si viene, sigue siendo un entero no negativo.
    km: enteroOpc.pipe(z.number("Kilometraje inválido").int().min(0, "El kilometraje no puede ser negativo").nullable()),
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

