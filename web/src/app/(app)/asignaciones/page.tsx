import Link from "next/link";
import { unoDe } from "@/lib/filtros";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarAsignaciones } from "@/modules/asignaciones/queries";

export const dynamic = "force-dynamic";
const ESTADOS = ["programada", "en_curso", "cerrada", "cancelada"] as const;
const tono = { programada: "neutro", en_curso: "ok", cerrada: "neutro", cancelada: "mal" } as const;

export default async function AsignacionesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; estado?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const q = await searchParams;
  const estado = unoDe(ESTADOS, q.estado);
  const { filas: lista, total } = await listarAsignaciones(estado);
  return (
    <>
      <Titulo accion={puede(perfil.rol, ESCRITURA_FLOTA) ? <Link href="/asignaciones/nueva" className={enlacePrincipal}>Nueva asignación</Link> : null}>Asignaciones</Titulo>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Link href="/asignaciones" className={`${enlace} ${!estado ? "font-semibold" : ""}`}>Todas</Link>
        {ESTADOS.map((e) => <Link key={e} href={`/asignaciones?estado=${e}`} className={`${enlace} ${estado === e ? "font-semibold" : ""}`}>{e.replace("_", " ")}</Link>)}
      </div>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
        {lista.length < total && <p className="mb-3 text-xs text-[var(--tinta-2)]">Se muestran las {lista.length} más recientes de {total}.</p>}
      <div className="overflow-x-auto">
        <table className="oc-3 oc-5 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Vehículo</th><th>Chofer</th><th>Tipo</th><th>Inicio</th><th>Fin</th><th>Estado</th></tr></thead>
          <tbody>
            {lista.map((a) => (
              <tr key={a.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/asignaciones/${a.id}`} className="underline">{a.vehiculos?.patente ?? "—"}</Link></td>
                <td>{a.choferes ? `${a.choferes.apellido}, ${a.choferes.nombre}` : "—"}</td>
                <td>{a.tipo}</td><td>{formatoFechaHora(a.inicio)}</td><td>{formatoFechaHora(a.fin)}</td>
                <td><Insignia tono={tono[a.estado]}>{a.estado.replace("_", " ")}</Insignia></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={6} className="py-6 text-center opacity-60">Sin asignaciones.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
