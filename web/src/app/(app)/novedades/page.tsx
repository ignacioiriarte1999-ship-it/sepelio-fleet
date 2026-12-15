import Link from "next/link";
import { unoDe } from "@/lib/filtros";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { listarNovedades } from "@/modules/novedades/queries";
import { ESTADOS_NOVEDAD } from "@/modules/novedades/schemas";

export const dynamic = "force-dynamic";
const tono = { baja: "neutro", media: "aviso", alta: "mal", critica: "mal" } as const;

export default async function NovedadesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; estado?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const q = await searchParams;
  const estado = unoDe(ESTADOS_NOVEDAD, q.estado);
  const { filas: lista, total } = await listarNovedades(estado);
  return (
    <>
      <Titulo accion={perfil.rol !== "gerente" && perfil.rol !== "consulta" ? <Link href="/novedades/nueva" className={enlacePrincipal}>Reportar novedad</Link> : null}>Novedades</Titulo>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Link href="/novedades" className={`${enlace} ${!estado ? "font-semibold" : ""}`}>Todas</Link>
        {ESTADOS_NOVEDAD.map((e) => <Link key={e} href={`/novedades?estado=${e}`} className={`${enlace} ${estado === e ? "font-semibold" : ""}`}>{e.replace("_", " ")}</Link>)}
      </div>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
        {lista.length < total && <p className="mb-3 text-xs text-[var(--tinta-2)]">Se muestran las {lista.length} más recientes de {total}.</p>}
      <div className="overflow-x-auto">
        <table className="oc-1 oc-3 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Fecha</th><th>Vehículo</th><th>Tipo</th><th>Descripción</th><th>Severidad</th><th>Estado</th></tr></thead>
          <tbody>
            {lista.map((n) => (
              <tr key={n.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2">{formatoFechaHora(n.fecha_hora)}</td>
                <td className="font-medium">{n.vehiculos?.patente}</td><td>{n.tipo}</td>
                <td className="max-w-28 truncate sm:max-w-64"><Link href={`/novedades/${n.id}`} className="underline">{n.descripcion}</Link></td>
                <td><Insignia tono={tono[n.severidad]}>{n.severidad}</Insignia></td>
                <td><Insignia tono={n.estado === "cerrada" || n.estado === "resuelta" ? "ok" : "aviso"}>{n.estado.replace("_", " ")}</Insignia></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={6} className="py-6 text-center opacity-60">Sin novedades.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
