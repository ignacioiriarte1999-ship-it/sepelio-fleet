export type EstadoVencimiento = "sin_fecha" | "vencido" | "por_vencer" | "vigente";

/** Compara solo fechas (AAAA-MM-DD), sin zonas horarias. `dias` = ventana de "por vencer". */
export function estadoVencimiento(fecha: string | null, hoy: string, dias = 30): EstadoVencimiento {
  if (!fecha) return "sin_fecha";
  if (fecha < hoy) return "vencido";
  const limite = new Date(`${hoy}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + dias);
  return fecha <= limite.toISOString().slice(0, 10) ? "por_vencer" : "vigente";
}

/** Fecha de hoy en Argentina como AAAA-MM-DD. */
export function hoyAR(ahora = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(ahora);
}

export function formatoFecha(f: string | null): string {
  if (!f) return "—";
  const [a, m, d] = f.split("-");
  return `${d}/${m}/${a}`;
}

const TZ = "America/Argentina/Buenos_Aires";

/** Valor por defecto para <input type="datetime-local"> en hora argentina: AAAA-MM-DDTHH:mm. */
export function ahoraLocalAR(ahora = new Date()): string {
  const f = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(ahora);
  return f.replace(" ", "T");
}

/** Convierte lo que envía datetime-local (hora argentina, sin zona) a un instante ISO. Argentina no usa horario de verano. */
export function instanteDesdeLocalAR(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatoFechaHora(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("es-AR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

/** «lunes 30 de noviembre» a partir de una fecha AAAA-MM-DD (sin zonas horarias: es solo calendario). */
export function formatoFechaLarga(fecha: string): string {
  return new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${fecha}T12:00:00Z`));
}

/** «noviembre de 2026» a partir de AAAA-MM. */
export function formatoMes(mes: string): string {
  return new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-01T12:00:00Z`));
}
