import { z } from "zod";
import { fechaOpc, soloDigitos, textoOpc, textoReq } from "@/lib/validacion";
import { cuitValido } from "@/lib/validacion";

export const choferSchema = z.object({
  nombre: textoReq("El nombre", 60),
  apellido: textoReq("El apellido", 60),
  legajo: textoOpc(30),
  fecha_ingreso: fechaOpc,
  licencia_categoria: textoOpc(20),
  licencia_numero: textoOpc(40),
  licencia_vencimiento: fechaOpc,
});

export const choferEdicionSchema = choferSchema.extend({
  estado: z.enum(["activo", "suspendido", "baja"], "Estado inválido"),
});

export const datosPersonalesSchema = z.object({
  dni: z.string().trim().nullish().transform((v) => (v ? soloDigitos(v) : null))
    .refine((v) => v === null || /^\d{7,8}$/.test(v), "DNI inválido (7 u 8 dígitos)"),
  cuil: z.string().trim().nullish().transform((v) => (v ? soloDigitos(v) : null))
    .refine((v) => v === null || cuitValido(v), "CUIL inválido (revisá el dígito verificador)"),
  domicilio: textoOpc(200),
  telefono: textoOpc(40),
  fecha_nacimiento: fechaOpc.refine((v) => v === null || v < new Date().toISOString().slice(0, 10), "La fecha de nacimiento debe ser pasada"),
});
