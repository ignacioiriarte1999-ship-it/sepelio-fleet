/**
 * Cuándo le toca a un vehículo la próxima vez de un plan de mantenimiento.
 * Replica la cuenta del motor de recordatorios (`generar_recordatorios`, en la base):
 * - por fecha: último service cerrado del plan (o el alta del vehículo) + intervalo en días;
 * - por km: km de ese service (o la primera lectura del odómetro) + intervalo en km.
 * Es solo para mostrar en los formularios: los avisos los sigue generando la base.
 */

export interface Intervalos { intervalo_km: number | null; intervalo_dias: number | null }

export interface Historial {
  /** Fecha de egreso del último service cerrado de este plan en este vehículo. */
  ultFecha: string | null;
  /** Km de ese service (si la orden no lo tenía, el odómetro a esa fecha). */
  ultKm: number | null;
  fechaAlta: string;
  /** Primera lectura del odómetro del vehículo (base cuando nunca se hizo el plan). */
  kmInicial: number | null;
  kmActual: number;
}

export type EstadoPlan = "vencido" | "proximo" | "al_dia";

export interface Vencimiento {
  fecha: string | null;
  km: number | null;
  faltanDias: number | null;
  faltanKm: number | null;
  estado: EstadoPlan;
}

/**
 * Cuánto antes se marca un plan como «próximo». Sale de las reglas de aviso que configura el admin
 * (`recordatorio_reglas`), para que la pantalla diga lo mismo que va a avisar el sistema.
 * `null` = ninguna regla avisa por ese lado, así que por ahí nunca es «próximo».
 */
export interface Anticipacion { km: number | null; dias: number | null }

/** Una regla de aviso, tal como la guarda la base. */
export interface ReglaAviso { base: string; anticipaciones_dias: number[] | null; anticipacion_km: number | null }

const mayor = (ns: number[]) => (ns.length ? Math.max(...ns) : null);

/** El aviso más temprano entre las reglas activas de planes de mantenimiento. */
export function anticipacionDeReglas(reglas: ReglaAviso[]): Anticipacion {
  const porFecha = reglas.filter((r) => r.base === "fecha" || r.base === "ambos");
  const porKm = reglas.filter((r) => r.base === "km" || r.base === "ambos");
  return {
    dias: mayor(porFecha.flatMap((r) => r.anticipaciones_dias ?? [])),
    km: mayor(porKm.flatMap((r) => (r.anticipacion_km != null ? [r.anticipacion_km] : []))),
  };
}

const DIA = 86_400_000;
const aFecha = (f: string) => Date.parse(`${f}T00:00:00Z`);

export function sumarDias(fecha: string, dias: number): string {
  return new Date(aFecha(fecha) + dias * DIA).toISOString().slice(0, 10);
}
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aFecha(hasta) - aFecha(desde)) / DIA);
}

export function calcularVencimiento(plan: Intervalos, h: Historial, hoy: string, ant: Anticipacion): Vencimiento {
  const fecha = plan.intervalo_dias != null ? sumarDias(h.ultFecha ?? h.fechaAlta, plan.intervalo_dias) : null;
  const km = plan.intervalo_km != null ? (h.ultFecha != null ? h.ultKm ?? 0 : h.kmInicial ?? 0) + plan.intervalo_km : null;
  const faltanDias = fecha != null ? diasEntre(hoy, fecha) : null;
  const faltanKm = km != null ? km - h.kmActual : null;
  // Vencido es un hecho del plan; «próximo» es «el sistema está por avisarlo», así que depende de las reglas.
  const estado: EstadoPlan =
    (faltanDias != null && faltanDias < 0) || (faltanKm != null && faltanKm <= 0) ? "vencido"
    : (ant.dias != null && faltanDias != null && faltanDias <= ant.dias) || (ant.km != null && faltanKm != null && faltanKm <= ant.km) ? "proximo"
    : "al_dia";
  return { fecha, km, faltanDias, faltanKm, estado };
}

const miles = (n: number) => n.toLocaleString("es-AR");
const dias = (n: number) => (n === 1 ? "1 día" : `${miles(n)} días`);

/** «vencido hace 300 km», «faltan 800 km o 12 días», «vence hoy»… */
export function describirVencimiento(v: Vencimiento): string {
  const p: string[] = [];
  if (v.estado === "vencido") {
    if (v.faltanKm != null && v.faltanKm < 0) p.push(`${miles(-v.faltanKm)} km`);
    if (v.faltanDias != null && v.faltanDias < 0) p.push(dias(-v.faltanDias));
    return p.length ? `vencido hace ${p.join(" y ")}` : "vencido: llegó al km";
  }
  if (v.faltanDias === 0) return "vence hoy";
  if (v.faltanKm != null) p.push(`${miles(v.faltanKm)} km`);
  if (v.faltanDias != null) p.push(dias(v.faltanDias));
  return `${p.length === 1 && p[0]!.startsWith("1 ") ? "falta" : "faltan"} ${p.join(" o ")}`;
}

const PESO: Record<EstadoPlan, number> = { vencido: 0, proximo: 1, al_dia: 2 };
/** Primero lo vencido, después lo próximo; dentro de cada grupo, lo más urgente. */
export function porUrgencia<T extends { venc: Vencimiento }>(a: T, b: T): number {
  const urg = (v: Vencimiento) => Math.min(v.faltanKm != null ? v.faltanKm / 30 : Infinity, v.faltanDias ?? Infinity);
  return PESO[a.venc.estado] - PESO[b.venc.estado] || urg(a.venc) - urg(b.venc);
}
