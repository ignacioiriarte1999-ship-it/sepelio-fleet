import { coincide } from "@/lib/filtros";

/** Tipos de aviso (columna notificaciones.tipo), en el orden en que se ofrecen en el filtro. */
export const TIPOS_AVISO: [string, string][] = [
  ["recordatorio", "Vencimientos"],
  ["novedad", "Novedades"],
  ["multa", "Multas"],
  ["servicio", "Servicios"],
  ["asignacion", "Asignaciones"],
  ["gasto", "Gastos"],
  ["combustible", "Combustible"],
  ["kilometraje", "Kilometraje"],
  ["taller", "Taller"],
];

const SINGULAR: Record<string, string> = {
  recordatorio: "Vencimiento", novedad: "Novedad", multa: "Multa", servicio: "Servicio", asignacion: "Asignación",
  gasto: "Gasto", combustible: "Combustible", kilometraje: "Kilometraje", taller: "Taller",
};

/** Etiqueta corta que acompaña a cada aviso en la bandeja. */
export const etiquetaTipo = (tipo: string) => SINGULAR[tipo] ?? "Aviso";

export interface FiltroAvisos { q?: string; tipo?: string; sinLeer?: boolean }
export function filtrarAvisos<T extends { tipo: string; titulo: string; leida_at: string | null }>(lista: T[], f: FiltroAvisos): T[] {
  return lista.filter((n) => (!f.tipo || n.tipo === f.tipo) && (!f.sinLeer || !n.leida_at) && coincide([n.titulo], f.q ?? ""));
}
