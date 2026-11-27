/**
 * Cola local de cargas de combustible para trabajar sin señal. Lógica pura con almacenamiento inyectable
 * (IndexedDB en el navegador, memoria en las pruebas).
 *
 * Reglas de seguridad y consistencia:
 *  - Cada carga lleva su propia clave de idempotencia (`id`): si se envía dos veces el servidor no la duplica.
 *  - Se envían EN ORDEN de creación (el km debe ser creciente) y ante un problema de red se corta: no se saltea ninguna.
 *  - Una carga que el servidor rechaza (p. ej. km menor al anterior) NO se reintenta sola: queda «rechazada» a la vista
 *    del usuario, que decide si descartarla o corregirla.
 *  - Una cola solo envía lo del usuario que tiene la sesión abierta; lo de otros se conserva (no se pierde) y se purga a los 14 días.
 */
export interface ItemCola {
  id: string;                          // = id_cliente
  usuario: string;
  creado: number;
  datos: Record<string, string>;
  estado: "pendiente" | "rechazada";
  error?: string;
}
export interface Almacen { listar(): Promise<ItemCola[]>; guardar(i: ItemCola): Promise<void>; borrar(id: string): Promise<void> }
export type ResultadoEnvio = { tipo: "ok" } | { tipo: "rechazo"; error: string } | { tipo: "reintentar" };
export interface ResumenSync { enviadas: number; rechazadas: number; pendientes: number; cortado: boolean }

export const DIAS_RETENCION = 14;

export function crearCola(almacen: Almacen, ahora: () => number = Date.now) {
  const ordenar = (xs: ItemCola[]) => [...xs].sort((a, b) => a.creado - b.creado || a.id.localeCompare(b.id));
  return {
    async encolar(usuario: string, id: string, datos: Record<string, string>): Promise<ItemCola> {
      const existente = (await almacen.listar()).find((i) => i.id === id);
      if (existente) return existente;                                   // reintento de la misma carga: no se duplica
      const item: ItemCola = { id, usuario, creado: ahora(), datos: { ...datos }, estado: "pendiente" };
      await almacen.guardar(item);
      return item;
    },
    async delUsuario(usuario: string): Promise<ItemCola[]> {
      return ordenar((await almacen.listar()).filter((i) => i.usuario === usuario));
    },
    async descartar(usuario: string, id: string): Promise<boolean> {
      const i = (await almacen.listar()).find((x) => x.id === id && x.usuario === usuario);
      if (!i) return false;
      await almacen.borrar(id);
      return true;
    },
    /** Vuelve a poner una rechazada como pendiente (el usuario la corrigió o quiere reintentar). */
    async reintentar(usuario: string, id: string, datos?: Record<string, string>): Promise<boolean> {
      const i = (await almacen.listar()).find((x) => x.id === id && x.usuario === usuario);
      if (!i) return false;
      await almacen.guardar({ ...i, datos: datos ? { ...datos } : i.datos, estado: "pendiente", error: undefined });
      return true;
    },
    async purgarVencidos(): Promise<number> {
      const limite = ahora() - DIAS_RETENCION * 86_400_000;
      const viejos = (await almacen.listar()).filter((i) => i.creado < limite);
      for (const i of viejos) await almacen.borrar(i.id);
      return viejos.length;
    },
    async sincronizar(usuario: string, enviar: (i: ItemCola) => Promise<ResultadoEnvio>): Promise<ResumenSync> {
      const propios = (await this.delUsuario(usuario)).filter((i) => i.estado === "pendiente");
      let enviadas = 0, rechazadas = 0, cortado = false;
      for (const item of propios) {
        const r = await enviar(item);
        if (r.tipo === "ok") { await almacen.borrar(item.id); enviadas++; }
        else if (r.tipo === "rechazo") { await almacen.guardar({ ...item, estado: "rechazada", error: r.error }); rechazadas++; }
        else { cortado = true; break; }                                   // sin red / servidor caído: se conserva el orden
      }
      const restantes = (await this.delUsuario(usuario)).filter((i) => i.estado === "pendiente").length;
      return { enviadas, rechazadas, pendientes: restantes, cortado };
    },
  };
}

export const memoriaAlmacen = (): Almacen => {
  const m = new Map<string, ItemCola>();
  return { listar: async () => [...m.values()].map((i) => ({ ...i, datos: { ...i.datos } })), guardar: async (i) => void m.set(i.id, { ...i }), borrar: async (id) => void m.delete(id) };
};
