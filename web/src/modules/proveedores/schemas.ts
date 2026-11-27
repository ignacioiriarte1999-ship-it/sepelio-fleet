import { z } from "zod";
import { cuitValido, soloDigitos, textoOpc, textoReq } from "@/lib/validacion";

export const TIPOS_PROVEEDOR: [string, string][] = [
  ["taller", "Taller"], ["estacion", "Estación de servicio"], ["aseguradora", "Aseguradora"], ["gestoria", "Gestoría"], ["otro", "Otro"],
];

export const proveedorSchema = z.object({
  razon_social: textoReq("La razón social", 120),
  cuit: z.string().trim().nullish().transform((v) => (v ? soloDigitos(v) : null))
    .refine((v) => v === null || cuitValido(v), "CUIT inválido (revisá el dígito verificador)"),
  tipo: z.enum(["taller", "estacion", "aseguradora", "gestoria", "otro"], "Tipo inválido"),
  contacto: textoOpc(100),
  telefono: textoOpc(40),
  email: z.string().trim().nullish().transform((v) => (v ? v : null))
    .refine((v) => v === null || z.string().email().safeParse(v).success, "Correo inválido"),
  activo: z.string().nullish().transform((v) => v === "on"),
});
