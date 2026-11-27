/** Enlace al registro que originó un importe del detalle. Las cargas de combustible no tienen ficha propia: se abre su listado. */
export function enlaceOrigen(tipo: string, enlaceId: string): string {
  if (tipo === "mantenimiento") return `/mantenimiento/${enlaceId}`;
  if (tipo === "gasto_directo" || tipo === "gasto_general") return `/gastos/${enlaceId}`;
  return "/combustible";
}
