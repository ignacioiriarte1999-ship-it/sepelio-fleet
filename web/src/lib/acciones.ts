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

/** Traduce errores de Postgres. Los triggers de la BD ya devuelven mensajes en español. */
export function mensajeDeError(e: ErrorBD): string {
  switch (e.code) {
    case "23505": return duplicado(e.message);
    case "42501": return e.message.includes("row-level security") || e.message.includes("permission denied")
      ? "No tenés permiso para esta operación." : e.message;
    case "23P01": return "Ya hay una asignación que se superpone en ese horario (el vehículo o el chofer están ocupados).";
    case "23503": return "El registro relacionado no existe o está en uso.";
    default: return e.message.split("\n")[0] ?? "Error inesperado";
  }
}
