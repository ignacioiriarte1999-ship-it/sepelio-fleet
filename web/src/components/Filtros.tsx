import Link from "next/link";

export interface SelectorFiltro { nombre: string; label: string; opciones: [string, string][]; valor: string }

/**
 * Barra de filtros de un listado. Es un formulario GET: funciona sin JavaScript y deja el filtro en la URL.
 *
 * `total` es cuántas hay en la base; `cargadas`, cuántas llegaron (la consulta tiene un límite); y
 * `mostrados`, cuántas de esas pasan el filtro. Son tres números distintos y hay que decir la verdad
 * sobre los tres: cuando el límite recorta, el buscador solo alcanza a lo que llegó, y quien mira
 * tiene que saberlo antes de concluir que algo no está.
 */
export function Filtros({ ruta, q, buscar, selectores = [], casilla, total, cargadas, mostrados }: {
  ruta: string; q: string; buscar: string; selectores?: SelectorFiltro[]; casilla?: { nombre: string; label: string; marcada: boolean }; total: number; cargadas: number; mostrados: number;
}) {
  const activo = q !== "" || selectores.some((s) => s.valor !== "") || casilla?.marcada === true;
  const recortado = cargadas < total;
  return (
    <form method="get" action={ruta} role="search" className="mb-4 space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[12rem] basis-full flex-col gap-1 text-sm sm:basis-0 sm:flex-1">
          <span className="sr-only">Buscar</span>
          <input type="search" name="q" defaultValue={q} placeholder={buscar} autoComplete="off" maxLength={80} />
        </label>
        {selectores.map((s) => (
          <select key={s.nombre} name={s.nombre} defaultValue={s.valor} aria-label={s.label} className="min-w-0 flex-1 sm:flex-none">
            <option value="">{s.label}: todos</option>
            {s.opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        ))}
        {casilla && (
          <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
            <input type="checkbox" name={casilla.nombre} value="1" defaultChecked={casilla.marcada} />{casilla.label}
          </label>
        )}
        <button className="min-h-11 rounded-[var(--radio)] border border-[var(--linea-fuerte)] bg-[var(--superficie)] px-3.5 py-1.5 text-sm font-medium hover:bg-[var(--superficie-2)] md:min-h-9">Filtrar</button>
        {activo && <Link href={ruta} className="inline-flex min-h-11 items-center px-1 text-sm md:min-h-9">Limpiar</Link>}
      </div>
      <p className="text-xs text-[var(--tinta-2)]" aria-live="polite">
        {recortado
          ? `${mostrados} de ${total}: se muestran las ${cargadas} más recientes${activo ? ", y la búsqueda solo alcanza a esas" : ""}`
          : mostrados === total ? `${total} en total` : `${mostrados} de ${total}`}
      </p>
    </form>
  );
}
