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

/** Traduce errores de Postgres. Los triggers de la BD ya devuelven mensajes en español. */
export function mensajeDeError(e: ErrorBD): string {
  switch (e.code) {
    case "23505": return "Ya existe un registro con esos datos (patente, CUIT, legajo, DNI…).";
    case "42501": return e.message.includes("row-level security") || e.message.includes("permission denied")
      ? "No tenés permiso para esta operación." : e.message;
    case "23P01": return "Ya hay una asignación que se superpone en ese horario (el vehículo o el chofer están ocupados).";
    case "23503": return "El registro relacionado no existe o está en uso.";
    default: return e.message.split("\n")[0] ?? "Error inesperado";
  }
}
