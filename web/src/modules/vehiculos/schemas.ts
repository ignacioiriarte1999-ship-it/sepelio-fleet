import { z } from "zod";
import { enteroOpc, PATENTE, positivoReq, textoOpc, textoReq } from "@/lib/validacion";

export const TIPOS_VEHICULO = [["funebre", "Coche fúnebre"], ["traslado", "Unidad de traslado"], ["camioneta", "Camioneta"], ["administrativo", "Administrativo"]] as [string, string][];
export const COMBUSTIBLES = [["nafta", "Nafta"], ["gasoil", "Gasoil"], ["gnc", "GNC"]] as [string, string][];

export const vehiculoSchema = z.object({
  patente: z.string().trim().toUpperCase().regex(PATENTE, "Patente inválida (formato AAA123 o AA123BB)"),
  tipo: z.enum(["funebre", "traslado", "camioneta", "administrativo"], "Tipo inválido"),
  marca: textoReq("La marca", 60),
  modelo: textoReq("El modelo", 60),
  anio: enteroOpc.refine((v) => v === null || (v >= 1950 && v <= 2100), "Año inválido"),
  vin: textoOpc(30),
  nro_motor: textoOpc(30),
  combustible: z.enum(["nafta", "gasoil", "gnc"], "Combustible inválido"),
  capacidad_tanque_l: positivoReq("La capacidad del tanque", 999),
});

/** Solo en el alta: el km con que entra a la flota. No es una columna del vehículo: se guarda como primera lectura de odómetro. */
export const kmInicialSchema = enteroOpc.refine((v) => v === null || (v >= 0 && v <= 3_000_000), "Kilómetros inválidos");

/** En la edición solo se puede alternar entre activo y fuera de servicio (taller y baja tienen su propio circuito). */
export const vehiculoEdicionSchema = vehiculoSchema.extend({
  estado: z.enum(["activo", "fuera_de_servicio"], "Estado inválido"),
});

export const motivoSchema = z.object({ motivo: z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").max(300) });
