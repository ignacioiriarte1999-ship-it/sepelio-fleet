/**
 * Lecturas a la base: distinguir «no hay nada» de «no se pudo averiguar».
 *
 * Una lista vacía es una respuesta válida: puede que no haya registros, o que RLS no deje ver
 * ninguno (en ese caso Postgres devuelve 0 filas, sin error). Un `error`, en cambio, significa que
 * la consulta no se pudo hacer: una columna que ya no existe, la base caída, un permiso de tabla.
 *
 * Mostrar «todavía no hay vehículos cargados» cuando en realidad falló la consulta es mentirle a
 * quien mira, y esconde la falla justo cuando hace falta verla. Por eso acá se corta: la pantalla
 * de error avisa que algo salió mal y el detalle queda en el registro del servidor.
 */

interface ErrorBD {
  code?: string;
  message: string;
}

interface Respuesta<T> {
  data: T | null;
  error: ErrorBD | null;
}

export class ErrorDeLectura extends Error {
  readonly codigo?: string;
  constructor(mensaje: string, e: ErrorBD) {
    super(`${mensaje}: ${e.message}${e.code ? ` (${e.code})` : ""}`);
    this.name = "ErrorDeLectura";
    this.codigo = e.code;
  }
}

/** Las filas de un listado. Sin resultados devuelve `[]`; si la consulta falló, corta. */
export function filas<T>(r: Respuesta<T[]>, que: string): T[] {
  if (r.error) throw new ErrorDeLectura(`No se pudieron leer ${que}`, r.error);
  return r.data ?? [];
}

/** Una fila o ninguna (`maybeSingle`). No encontrarla devuelve `null`; si la consulta falló, corta. */
export function fila<T>(r: Respuesta<T>, que: string): T | null {
  if (r.error) throw new ErrorDeLectura(`No se pudo leer ${que}`, r.error);
  return r.data;
}

/** Un listado que puede venir recortado: las filas que llegaron y cuántas hay en realidad. */
export interface Listado<T> {
  filas: T[];
  /** Cuántas cumplen la consulta, contando las que el límite dejó afuera. */
  total: number;
}

/**
 * Las filas de un listado junto con el total verdadero. Mismo criterio que `filas`: sin resultados
 * devuelve una lista vacía, y si la consulta falló, corta.
 *
 * El `limit` recorta lo que viaja, pero `count` cuenta todo lo que la consulta encontró. Sin ese
 * número la pantalla no puede saber que está mostrando una parte, y termina afirmando «100 en
 * total» cuando hay 749: el mismo pecado que una lista vacía que en realidad era una falla.
 */
export function listado<T>(r: Respuesta<T[]> & { count: number | null }, que: string): Listado<T> {
  if (r.error) throw new ErrorDeLectura(`No se pudieron leer ${que}`, r.error);
  const f = r.data ?? [];
  return { filas: f, total: r.count ?? f.length };
}
