import Link from "next/link";
import { Filtros } from "@/components/Filtros";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { filtrarCargas, texto } from "@/lib/filtros";
import { formatoFechaHora } from "@/lib/fechas";
import { CARGA_COMBUSTIBLE, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { anularCarga, marcarRevisada } from "@/modules/combustible/actions";
import { unidad } from "@/modules/combustible/schemas";
import { listarCargas } from "@/modules/combustible/queries";

export const dynamic = "force-dynamic";

export default async function CombustiblePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; revision?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer");
  const q = await searchParams;
  const { filas: todas, total } = await listarCargas();
  const fq = texto(q.q);
  const revision = texto(q.revision) === "1";
  const cargas = filtrarCargas(todas, { q: fq, revision });
  const puedeCargar = puede(perfil.rol, CARGA_COMBUSTIBLE);
  const puedeAnular = perfil.rol === "admin" || perfil.rol === "operador";
  return (
    <>
      <Titulo accion={puedeCargar ? <Link href="/combustible/nueva" className={enlacePrincipal}>Registrar carga</Link> : null}>Combustible</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <Filtros ruta="/combustible" q={fq} buscar="Buscar por patente, chofer o comprobante" total={total} cargadas={todas.length} mostrados={cargas.length}
        casilla={{ nombre: "revision", label: "Solo a revisar", marcada: revision }} />
      <div className="overflow-x-auto">
        <table className="tarjetas tarjetas-t2 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Fecha</th><th>Vehículo</th><th className="hidden sm:table-cell">Chofer</th><th>Cantidad</th><th>Importe</th><th>Km</th><th></th></tr></thead>
          <tbody>
            {cargas.map((c) => (
              <tr key={c.id} className="border-b border-black/5 align-top dark:border-white/10">
                <td data-label="Fecha" className="py-2"><Link href={`/combustible/${c.id}`} className="underline">{formatoFechaHora(c.fecha_hora)}</Link></td>
                <td className="font-medium">{c.vehiculos?.patente ?? "—"}</td>
                <td data-label="Chofer" className="hidden sm:table-cell">{c.choferes ? `${c.choferes.apellido}, ${c.choferes.nombre}` : "—"}</td>
                <td data-label="Cantidad"><span>{c.litros.toLocaleString("es-AR")} {unidad(c.combustible)}{c.combustible === "gnc" ? " de GNC" : c.combustible === "nafta" ? " de nafta" : " de gasoil"} {c.tanque_lleno && <Insignia tono="neutro">lleno</Insignia>}</span></td>
                <td data-label="Importe">${c.importe_total.toLocaleString("es-AR")}</td>
                <td data-label="Km">
                  <span>{c.km === null ? <span className="opacity-60" title="Esta carga no informó kilometraje">sin km</span> : c.km.toLocaleString("es-AR")} {c.requiere_revision && <Insignia tono="aviso">revisar</Insignia>}</span>
                  {c.requiere_revision && (
                    <span className="mt-1 block max-w-xs text-xs text-[var(--tinta-2)]">
                      {c.motivo_revision}
                      {puedeAnular && <form action={marcarRevisada.bind(null, c.id)} className="mt-1"><button className="inline-flex min-h-11 items-center underline md:min-h-0">Dar por revisada</button></form>}
                    </span>
                  )}
                </td>
                {puedeAnular && (
                  <td className="sm:hidden">
                    <details className="[&[open]>summary]:text-[var(--peligro)]">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs underline">Anular</summary>
                      <form action={anularCarga.bind(null, c.id)} className="flex items-center gap-2 pb-1">
                        <input name="motivo" placeholder="Motivo (mín. 5 letras)" required minLength={5} className="min-w-0 flex-1" />
                        <button className="min-h-11 shrink-0 rounded-[var(--radio)] border border-[var(--peligro)] px-3 text-xs text-[var(--peligro)]">Anular</button>
                      </form>
                    </details>
                  </td>
                )}
                <td className="no-tarjeta">{puedeAnular && (
                  <form action={anularCarga.bind(null, c.id)} className="hidden gap-1 sm:flex">
                    <input name="motivo" placeholder="Motivo" required minLength={5} className="w-28 rounded border border-[var(--borde-campo)] bg-transparent px-2 py-1 text-xs" />
                    <button className="text-xs underline">Anular</button>
                  </form>)}</td>
              </tr>
            ))}
            {cargas.length === 0 && <tr><td colSpan={7} className="py-6 text-center opacity-60">{todas.length === 0 ? "Sin cargas registradas." : "Ninguna carga coincide con el filtro."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
