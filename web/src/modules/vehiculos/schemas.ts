import { z } from "zod";
import { enteroOpc, fechaOpc, PATENTE, positivoOpc, textoOpc, textoReq } from "@/lib/validacion";

export const TIPOS_VEHICULO = [["funebre", "Coche fúnebre"], ["traslado", "Unidad de traslado"], ["camioneta", "Camioneta"], ["administrativo", "Administrativo"]] as [string, string][];
export const COMBUSTIBLES = [["nafta", "Nafta"], ["gasoil", "Gasoil"], ["gnc", "GNC"]] as [string, string][];
const ORDEN = ["nafta", "gasoil", "gnc"];

/** «Nafta + GNC» para mostrar. */
export const nombreCombustibles = (lista: string[]) => lista.map((c) => COMBUSTIBLES.find(([v]) => v === c)?.[1] ?? c).join(" + ");

/** Los formularios mandan un valor por casilla marcada: se juntan aparte porque Object.fromEntries se queda con uno solo. */
export const datosVehiculo = (f: FormData) => ({ ...Object.fromEntries(f), combustibles: f.getAll("combustibles").map(String) });

const campos = z.object({
  patente: z.string().trim().toUpperCase().regex(PATENTE, "Patente inválida (formato AAA123 o AA123BB)"),
  tipo: z.enum(["funebre", "traslado", "camioneta", "administrativo"], "Tipo inválido"),
  marca: textoReq("La marca", 60),
  modelo: textoReq("El modelo", 60),
  anio: enteroOpc.refine((v) => v === null || (v >= 1950 && v <= 2100), "Año inválido"),
  vin: textoOpc(30),
  nro_motor: textoOpc(30),
  combustibles: z.array(z.enum(["nafta", "gasoil", "gnc"], "Combustible inválido"), "Marcá al menos un combustible")
    .min(1, "Marcá al menos un combustible").max(3, "Combustible inválido")
    .transform((l) => [...new Set(l)].sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b))),
  capacidad_tanque_l: positivoOpc("La capacidad del tanque", 999),
  capacidad_gnc_m3: positivoOpc("La capacidad de GNC", 999),
});

/** Cada capacidad es obligatoria si el vehículo usa ese combustible, y se descarta si no lo usa. */
function conTanques<T extends z.infer<typeof campos>>(d: T, ctx: z.RefinementCtx) {
  const liquido = d.combustibles.includes("nafta") || d.combustibles.includes("gasoil");
  const gnc = d.combustibles.includes("gnc");
  if (liquido && d.capacidad_tanque_l === null) ctx.addIssue({ code: "custom", path: ["capacidad_tanque_l"], message: "Indicá la capacidad del tanque de nafta o gasoil (litros)" });
  if (gnc && d.capacidad_gnc_m3 === null) ctx.addIssue({ code: "custom", path: ["capacidad_gnc_m3"], message: "Indicá la capacidad de GNC (m³)" });
  return { ...d, capacidad_tanque_l: liquido ? d.capacidad_tanque_l : null, capacidad_gnc_m3: gnc ? d.capacidad_gnc_m3 : null };
}

export const vehiculoSchema = campos.transform(conTanques);

/** Vencimiento de la VTV (documento «rto» del vehículo). Vacío = todavía no la tiene o no se carga ahora. */
export const vtvSchema = fechaOpc.refine((v) => v === null || (v >= "2000-01-01" && v <= "2100-12-31"), "Fecha de vencimiento de la VTV inválida");

/** Solo en el alta: el km con que entra a la flota. No es una columna del vehículo: se guarda como primera lectura de odómetro. */
export const kmInicialSchema = enteroOpc.refine((v) => v === null || (v >= 0 && v <= 3_000_000), "Kilómetros inválidos");

/** En la edición solo se puede alternar entre activo y fuera de servicio (taller y baja tienen su propio circuito). */
export const vehiculoEdicionSchema = campos.extend({
  estado: z.enum(["activo", "fuera_de_servicio"], "Estado inválido"),
}).transform(conTanques);

export const motivoSchema = z.object({ motivo: z.string().trim().min(5, "Indicá un motivo (mínimo 5 caracteres)").max(300) });
