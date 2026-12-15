import Link from "next/link";
import { Filtros } from "@/components/Filtros";
import { Aviso, Insignia, Titulo, enlace } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { texto } from "@/lib/filtros";
import { exigirRol } from "@/lib/sesion";
import { pushEnv } from "@/lib/env";
import { marcarLeida, marcarTodasLeidas } from "@/modules/notificaciones/actions";
import { ActivarPush } from "@/modules/notificaciones/components/ActivarPush";
import { listarNotificaciones } from "@/modules/notificaciones/queries";
import { TIPOS_AVISO, etiquetaTipo, filtrarAvisos } from "@/modules/notificaciones/tipos";

export const dynamic = "force-dynamic";

export default async function NotificacionesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; tipo?: string; sin_leer?: string }> }) {
  await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const q = await searchParams;
  const todas = await listarNotificaciones();
  const [fq, ftipo, fsinLeer] = [texto(q.q), texto(q.tipo), texto(q.sin_leer) === "1"];
  const lista = filtrarAvisos(todas, { q: fq, tipo: ftipo, sinLeer: fsinLeer });
  const sinLeer = todas.filter((n) => !n.leida_at).length;
  // En el filtro solo aparecen los tipos que la persona efectivamente recibió.
  const presentes = new Set(todas.map((n) => n.tipo));
  const opciones = TIPOS_AVISO.filter(([t]) => presentes.has(t) || t === ftipo);
  return (
    <>
      <Titulo accion={<div className="flex gap-2"><Link href="/notificaciones/preferencias" className={enlace}>Preferencias</Link>
        {sinLeer > 0 && <form action={marcarTodasLeidas}><button className={enlace}>Marcar todas como leídas</button></form>}</div>}>Notificaciones</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <ActivarPush clavePublica={pushEnv()?.publicKey ?? null} compacto />
      {todas.length > 0 && (
        <Filtros ruta="/notificaciones" q={fq} buscar="Buscar por patente, servicio o texto" total={todas.length} cargadas={todas.length} mostrados={lista.length}
          selectores={[{ nombre: "tipo", label: "Tipo", valor: ftipo, opciones }]}
          casilla={{ nombre: "sin_leer", label: `Solo sin leer (${sinLeer})`, marcada: fsinLeer }} />
      )}
      <ul className="space-y-2">
        {lista.map((n) => (
          <li key={n.id} className={`rounded border px-3 py-2 text-sm ${n.leida_at ? "border-black/10 opacity-70 dark:border-white/15" : n.urgente ? "border-red-600 border-l-4 font-medium" : "border-[var(--acento)] font-medium"}`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  {n.urgente && <Insignia tono="mal">urgente</Insignia>}
                  <Insignia tono="neutro">{etiquetaTipo(n.tipo)}</Insignia>
                </div>
                {n.link ? <Link href={n.link} className="underline">{n.titulo}</Link> : n.titulo}
                <div className="text-xs font-normal opacity-60">{formatoFechaHora(n.creado_at)}</div>
              </div>
              {!n.leida_at && <form action={marcarLeida.bind(null, n.id)}><button className="text-xs underline">Marcar leída</button></form>}
            </div>
          </li>
        ))}
        {lista.length === 0 && <li className="py-6 text-center text-sm opacity-60">{todas.length === 0 ? "No tenés notificaciones." : "Ningún aviso coincide con el filtro."}</li>}
      </ul>
    </>
  );
}
