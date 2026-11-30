import { redirect } from "next/navigation";
import type { ZodError } from "zod";

/** Vuelve a la pantalla con un mensaje de error (sin JS en el cliente). */
export function fallar(ruta: string, mensaje: string): never {
  const sep = ruta.includes("?") ? "&" : "?";
  redirect(`${ruta}${sep}error=${encodeURIComponent(mensaje)}`);
}

export function exito(ruta: string, mensaje?: string): never {
  const sep = ruta.includes("?") ? "&" : "?";
  redirect(mensaje ? `${ruta}${sep}ok=${encodeURIComponent(mensaje)}` : ruta);
}

export function primerError(e: ZodError): string {
  return e.issues[0]?.message ?? "Datos inválidos";
}

interface ErrorBD { code?: string; message: string }

/** Campo repetido según el índice único que saltó (el nombre viene en el mensaje de Postgres). */
const CAMPOS_UNICOS: [RegExp, string][] = [
  [/vehiculos_patente/, "la patente"], [/vehiculos_vin/, "el VIN / chasis"], [/choferes_legajo/, "el legajo"], [/choferes_dp_dni/, "el DNI"],
  [/proveedores_cuit/, "el CUIT"], [/servicios_numero/, "el número de servicio"], [/categorias_gasto_nombre/, "el nombre de la categoría"],
  [/perfiles_email/, "el correo"], [/documentos_vigente/, "el tipo de documento (ya hay uno vigente)"],
];
export function duplicado(mensaje: string): string {
  const campo = CAMPOS_UNICOS.find(([re]) => re.test(mensaje))?.[1];
  return campo ? `Ya existe un registro con ${campo} que ingresaste.` : "Ya existe un registro con esos datos.";
}

/** Restricciones CHECK conocidas (las de los triggers ya traen su propio mensaje en español). */
const CHECKS: [RegExp, string][] = [
  [/asignaciones_km_ck/, "El km de llegada no puede ser menor al km de salida."],
];
export function chequeo(mensaje: string): string {
  const conocido = CHECKS.find(([re]) => re.test(mensaje))?.[1];
  if (conocido) return conocido;
  // Un CHECK sin traducción no debe mostrar el texto técnico de Postgres.
  return /violates check constraint/.test(mensaje) ? "Hay un dato fuera de lo permitido: revisá los valores ingresados." : mensaje.split("\n")[0] ?? "Datos inválidos";
}

/** Qué se superpone en una asignación (el nombre de la restricción viene en el mensaje de Postgres). */
export function solapamiento(mensaje: string): string {
  if (/asignaciones_vehiculo_sin_solape/.test(mensaje)) return "El vehículo ya tiene una asignación que se superpone en ese horario.";
  if (/asignaciones_chofer_sin_solape/.test(mensaje)) return "El chofer ya tiene una asignación que se superpone en ese horario.";
  return "Ya hay una asignación que se superpone en ese horario (el vehículo o el chofer están ocupados).";
}

/** Traduce errores de Postgres. Los triggers de la BD ya devuelven mensajes en español. */
export function mensajeDeError(e: ErrorBD): string {
  switch (e.code) {
    case "23505": return duplicado(e.message);
    case "42501": return e.message.includes("row-level security") || e.message.includes("permission denied")
      ? "No tenés permiso para esta operación." : e.message;
    case "23P01": return solapamiento(e.message);
    case "23514": return chequeo(e.message);
    case "23503": return "El registro relacionado no existe o está en uso.";
    default: return e.message.split("\n")[0] ?? "Error inesperado";
  }
}
