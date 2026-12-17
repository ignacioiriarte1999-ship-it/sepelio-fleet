import { z } from "zod";
import { idOpc, positivoReq, textoOpc, textoReq } from "@/lib/validacion";

const fechaReq = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").refine((v) => !Number.isNaN(Date.parse(v)), "Fecha inválida");

/**
 * Lo poco que se puede corregir de un gasto ya cargado.
 *
 * La base declara inmutables tipo_gasto, categoria_id, fecha, importe, vehiculo_id y servicio_id
 * (t31_inmutable): son justamente los que deciden a qué costo pertenece la plata, y cambiarlos
 * movería totales de informes ya mirados. Si alguno está mal, el gasto se anula y se carga de nuevo.
 * Queda lo descriptivo: con qué palabras se lo nombra, quién lo cobró y con qué comprobante.
 */
export const gastoEdicionSchema = z.object({
  descripcion: textoReq("La descripción", 300),
  proveedor_id: idOpc,
  nro_comprobante: textoOpc(40),
});

export const gastoSchema = z
  .object({
    tipo_gasto: z.enum(["general", "directo"], "Tipo de gasto inválido"),
    categoria_id: z.string().uuid("Elegí una categoría"),
    fecha: fechaReq,
    importe: positivoReq("El importe"),
    descripcion: textoReq("La descripción", 300),
    proveedor_id: idOpc,
    nro_comprobante: textoOpc(40),
    vehiculo_id: idOpc,
    servicio_id: idOpc,
  })
  .superRefine((d, ctx) => {
    if (d.tipo_gasto === "directo" && !d.vehiculo_id && !d.servicio_id)
      ctx.addIssue({ code: "custom", path: ["vehiculo_id"], message: "Un gasto directo debe imputarse a un vehículo, a un servicio o a ambos" });
    if (d.tipo_gasto === "general" && (d.vehiculo_id || d.servicio_id))
      ctx.addIssue({ code: "custom", path: ["vehiculo_id"], message: "Un gasto general no se imputa a un vehículo ni a un servicio: se distribuye después" });
  });

export const distribucionSchema = z
  .object({
    destino: z.enum(["vehiculos", "servicios"], "Destino inválido").default("vehiculos"),
    criterio: z.enum(["partes_iguales", "por_km", "manual"], "Criterio inválido"),
    desde: fechaReq,
    hasta: fechaReq,
  })
  .superRefine((d, ctx) => {
    if (d.desde > d.hasta) ctx.addIssue({ code: "custom", path: ["hasta"], message: "El período es inválido (desde > hasta)" });
    if (d.destino === "servicios" && d.criterio === "manual")
      ctx.addIssue({ code: "custom", path: ["criterio"], message: "Entre servicios se distribuye por partes iguales o por km" });
  });

/** Líneas manuales del formulario: campos `imp_<uuid>` con importe > 0. */
export function lineasManuales(form: Record<string, FormDataEntryValue>): { vehiculo_id: string; importe: number }[] {
  const out: { vehiculo_id: string; importe: number }[] = [];
  for (const [k, v] of Object.entries(form)) {
    if (!k.startsWith("imp_") || typeof v !== "string" || v.trim() === "") continue;
    const id = k.slice(4);
    const n = Number(v);
    if (z.string().uuid().safeParse(id).success && Number.isFinite(n) && n > 0) out.push({ vehiculo_id: id, importe: Math.round(n * 100) / 100 });
  }
  return out;
}

