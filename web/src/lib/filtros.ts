/** Filtros de los listados: se leen de la URL (?q=…&estado=…), así funcionan sin JavaScript y se pueden compartir. */

/** Minúsculas y sin tildes, para que «cordoba» encuentre «Córdoba». */
export const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Un valor de la URL puede venir repetido (array) o ausente: nos quedamos con un texto simple. */
export const texto = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 80) ?? "";

/** ¿Algún campo contiene todas las palabras buscadas? («hilux 2020» exige ambas, en cualquier campo). */
export function coincide(campos: (string | null | undefined)[], busqueda: string): boolean {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const pajar = normalizar(campos.filter(Boolean).join(" "));
  return palabras.every((p) => pajar.includes(p));
}

export interface FiltroVehiculos { q?: string; estado?: string; tipo?: string }
export function filtrarVehiculos<T extends { patente: string; marca: string; modelo: string; estado: string; tipo: string }>(lista: T[], f: FiltroVehiculos): T[] {
  return lista.filter((v) =>
    (!f.estado || v.estado === f.estado) && (!f.tipo || v.tipo === f.tipo) && coincide([v.patente, v.marca, v.modelo], f.q ?? ""));
}

export interface FiltroCargas { q?: string; revision?: boolean }
export function filtrarCargas<T extends { requiere_revision: boolean; nro_comprobante: string | null; vehiculos: { patente: string } | null; choferes: { nombre: string; apellido: string } | null }>(lista: T[], f: FiltroCargas): T[] {
  return lista.filter((c) =>
    (!f.revision || c.requiere_revision) &&
    coincide([c.vehiculos?.patente, c.choferes?.nombre, c.choferes?.apellido, c.nro_comprobante], f.q ?? ""));
}

export function filtrarGastos<T extends { descripcion: string; nro_comprobante: string | null; categorias_gasto: { nombre: string } | null; vehiculos: { patente: string } | null; servicios_funebres: { numero: string } | null; proveedores: { razon_social: string } | null }>(lista: T[], q: string): T[] {
  return lista.filter((g) => coincide([g.descripcion, g.nro_comprobante, g.categorias_gasto?.nombre, g.vehiculos?.patente, g.servicios_funebres?.numero, g.proveedores?.razon_social], q));
}

export function filtrarServicios<T extends { numero: string; origen: string | null; destino: string | null; observaciones: string | null }>(lista: T[], q: string): T[] {
  return lista.filter((s) => coincide([s.numero, s.origen, s.destino, s.observaciones], q));
}

export interface FiltroOrdenes { q?: string; estado?: string; tipo?: string }
export function filtrarOrdenes<T extends { estado: string; tipo: string; descripcion: string; vehiculos: { patente: string } | null; proveedores: { razon_social: string } | null }>(lista: T[], f: FiltroOrdenes): T[] {
  return lista.filter((o) => (!f.estado || o.estado === f.estado) && (!f.tipo || o.tipo === f.tipo) &&
    coincide([o.vehiculos?.patente, o.descripcion, o.proveedores?.razon_social], f.q ?? ""));
}

/**
 * El valor de la URL, solo si es uno de los permitidos (si no, sin filtro). Además le dice a TypeScript
 * cuál de ellos es, para que la consulta a la base valide el nombre del estado contra el esquema real.
 */
export function unoDe<T extends string>(permitidos: readonly T[], valor: string | undefined): T | undefined {
  return permitidos.includes(valor as T) ? (valor as T) : undefined;
}
