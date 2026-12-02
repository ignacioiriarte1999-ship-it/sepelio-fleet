import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarServicios } from "@/modules/servicios/queries";
import { ESTADOS_SERVICIO, TIPOS_SERVICIO } from "@/modules/servicios/schemas";

export const dynamic = "force-dynamic";
const tipoTxt = Object.fromEntries(TIPOS_SERVICIO);
const tono = { programado: "neutro", en_curso: "ok", finalizado: "neutro", cancelado: "mal" } as const;

export default async function ServiciosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; estado?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const q = await searchParams;
  const estado = (ESTADOS_SERVICIO as readonly string[]).includes(q.estado ?? "") ? q.estado : undefined;
  const lista = await listarServicios(estado);
  return (
    <>
      <Titulo accion={puede(perfil.rol, ESCRITURA_FLOTA) ? <Link href="/servicios/nuevo" className={enlacePrincipal}>Nuevo servicio</Link> : null}>Servicios</Titulo>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Link href="/servicios" className={`${enlace} ${!estado ? "font-semibold" : ""}`}>Todos</Link>
        {ESTADOS_SERVICIO.map((e) => <Link key={e} href={`/servicios?estado=${e}`} className={`${enlace} ${estado === e ? "font-semibold" : ""}`}>{e.replace("_", " ")}</Link>)}
      </div>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="oc-2 oc-4 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Número</th><th>Tipo</th><th>Inicio</th><th>Origen → destino</th><th>Estado</th></tr></thead>
          <tbody>
            {lista.map((s) => (
              <tr key={s.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/servicios/${s.id}`} className="underline">{s.numero}</Link></td>
                <td>{tipoTxt[s.tipo]}</td><td>{formatoFechaHora(s.inicio)}</td>
                <td className="max-w-64 truncate">{[s.origen, s.destino].filter(Boolean).join(" → ") || "—"}</td>
                <td><Insignia tono={tono[s.estado]}>{s.estado.replace("_", " ")}</Insignia></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={5} className="py-6 text-center opacity-60">Sin servicios.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
