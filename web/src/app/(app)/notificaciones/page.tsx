import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { marcarLeida, marcarTodasLeidas } from "@/modules/notificaciones/actions";
import { listarNotificaciones } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";

export default async function NotificacionesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const q = await searchParams;
  const lista = await listarNotificaciones();
  const sinLeer = lista.filter((n) => !n.leida_at).length;
  return (
    <>
      <Titulo accion={<div className="flex gap-2"><Link href="/notificaciones/preferencias" className={enlace}>Preferencias</Link>
        {sinLeer > 0 && <form action={marcarTodasLeidas}><button className={enlace}>Marcar todas como leídas</button></form>}</div>}>Notificaciones</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <ul className="space-y-2">
        {lista.map((n) => (
          <li key={n.id} className={`rounded border px-3 py-2 text-sm ${n.leida_at ? "border-black/10 opacity-70 dark:border-white/15" : n.urgente ? "border-red-600 border-l-4 font-medium" : "border-[var(--acento)] font-medium"}`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                {n.urgente && <span className="mr-2"><Insignia tono="mal">urgente</Insignia></span>}
                {n.link ? <Link href={n.link} className="underline">{n.titulo}</Link> : n.titulo}
                <div className="text-xs font-normal opacity-60">{formatoFechaHora(n.creado_at)}</div>
              </div>
              {!n.leida_at && <form action={marcarLeida.bind(null, n.id)}><button className="text-xs underline">Marcar leída</button></form>}
            </div>
          </li>
        ))}
        {lista.length === 0 && <li className="py-6 text-center text-sm opacity-60">No tenés notificaciones.</li>}
      </ul>
    </>
  );
}
