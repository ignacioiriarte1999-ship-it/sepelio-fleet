/** Utilidades puras de indicadores y exportación (probadas en kpi.test.ts). */

export const num = (v: unknown): number => (v === null || v === undefined || v === "" ? 0 : Number(v));
const aCent = (v: unknown) => Math.round(num(v) * 100);

export function variacionPct(actual: number, previo: number): number | null {
  if (!Number.isFinite(actual) || !Number.isFinite(previo) || previo === 0) return null;
  return Math.round(((actual - previo) / previo) * 1000) / 10;
}

export const moneda = (n: number) => `$${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const entero = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("es-AR"));
export const decimal = (n: number | null | undefined, d = 1) => (n === null || n === undefined ? "—" : n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }));

/** "2026-03" → "2026-03-01" o null. */
export function mesAFecha(m: string | undefined | null): string | null {
  return m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? `${m}-01` : null;
}

/** Valida un rango de meses (AAAA-MM). Máximo 36 meses, desde ≤ hasta. */
export function rangoMeses(desde: string | undefined, hasta: string | undefined): { desde: string; hasta: string } | null {
  const d = mesAFecha(desde), h = mesAFecha(hasta);
  if (!d || !h || d > h) return null;
  const [da, dm] = d.split("-").map(Number) as [number, number];
  const [ha, hm] = h.split("-").map(Number) as [number, number];
  return (ha - da) * 12 + (hm - dm) < 36 ? { desde: d, hasta: h } : null;
}

export const mesDe = (hoy: string, mesesAtras = 0): string => {
  const [a, m] = hoy.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1 - mesesAtras, 1)).toISOString().slice(0, 7);
};

export interface FilaFlota {
  vehiculo_id: string; patente: string; km_recorridos: number; km_medidos: number | null; litros_medidos: number | null; km_por_litro: number | null;
  costo_combustible: number; costo_mantenimiento: number; costo_gasto_directo: number; costo_gasto_general: number; costo_total: number;
  costo_por_km: number | null; dias_vigente: number; dias_en_taller: number; disponibilidad_pct: number | null;
  ordenes_cerradas: number; dias_inmovilizacion_prom: number | null;
}

/** Totales de la flota recalculados desde las filas (en centavos enteros: concilian exacto con la suma de las filas). */
export function totalesFlota(filas: FilaFlota[]) {
  const c = (f: (x: FilaFlota) => unknown) => filas.reduce((s, x) => s + aCent(f(x)), 0) / 100;
  const km = filas.reduce((s, x) => s + num(x.km_recorridos), 0);
  const kmM = filas.reduce((s, x) => s + num(x.km_medidos), 0);
  const lit = filas.reduce((s, x) => s + num(x.litros_medidos), 0);
  const vig = filas.reduce((s, x) => s + num(x.dias_vigente), 0);
  const tal = filas.reduce((s, x) => s + num(x.dias_en_taller), 0);
  const ord = filas.reduce((s, x) => s + num(x.ordenes_cerradas), 0);
  const inm = filas.reduce((s, x) => s + num(x.dias_inmovilizacion_prom) * num(x.ordenes_cerradas), 0);
  const total = c((x) => x.costo_total);
  return {
    km_recorridos: km, costo_combustible: c((x) => x.costo_combustible), costo_mantenimiento: c((x) => x.costo_mantenimiento),
    costo_gasto_directo: c((x) => x.costo_gasto_directo), costo_gasto_general: c((x) => x.costo_gasto_general), costo_total: total,
    costo_por_km: km > 0 ? Math.round((total / km) * 100) / 100 : null,
    km_por_litro: lit > 0 ? Math.round((kmM / lit) * 100) / 100 : null,
    disponibilidad_pct: vig > 0 ? Math.round((1000 * (vig - tal)) / vig) / 10 : null,
    ordenes_cerradas: ord, dias_inmovilizacion_prom: ord > 0 ? Math.round((inm / ord) * 10) / 10 : null,
  };
}

export interface FilaServicio {
  servicio_id: string; numero: string; tipo: string; estado: string; inicio: string; fin: string | null; horas: number | null;
  vehiculos_usados: number; km_recorridos: number; costo_combustible: number; costo_gasto_directo: number; costo_gasto_general: number;
  costo_total: number; costo_por_km: number | null;
}

/** Totales de servicios en centavos enteros (concilian exacto con la suma de las filas). */
export function totalesServicios(filas: FilaServicio[]) {
  const c = (f: (x: FilaServicio) => unknown) => filas.reduce((s, x) => s + aCent(f(x)), 0) / 100;
  const km = filas.reduce((s, x) => s + num(x.km_recorridos), 0);
  const total = c((x) => x.costo_total);
  return {
    servicios: filas.length, km_recorridos: km, costo_combustible: c((x) => x.costo_combustible), costo_gasto_directo: c((x) => x.costo_gasto_directo),
    costo_gasto_general: c((x) => x.costo_gasto_general), costo_total: total,
    costo_promedio: filas.length > 0 ? Math.round(total * 100 / filas.length) / 100 : null,
    costo_por_km: km > 0 ? Math.round((total / km) * 100) / 100 : null,
  };
}

// ---------- CSV (para Excel en español: separador «;» y coma decimal) ----------
export interface ColumnaCsv<T> { titulo: string; valor: (f: T) => string | number | null | undefined }

/** Neutraliza «inyección de fórmulas»: un texto que empieza con = + - @ (o tab/retorno) se prefija con apóstrofo. */
export function celdaCsv(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (typeof v === "number") s = Number.isFinite(v) ? String(v).replace(".", ",") : "";
  else {
    s = v.replace(/\r?\n/g, " ");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  }
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function aCsv<T>(columnas: ColumnaCsv<T>[], filas: T[]): string {
  const cab = columnas.map((c) => celdaCsv(c.titulo)).join(";");
  const cuerpo = filas.map((f) => columnas.map((c) => celdaCsv(c.valor(f))).join(";"));
  return [cab, ...cuerpo].join("\r\n") + "\r\n";
}
