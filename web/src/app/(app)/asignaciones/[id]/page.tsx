import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Titulo } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { anularAsignacion, cancelarAsignacion, cerrarAsignacion, iniciarAsignacion } from "@/modules/asignaciones/actions";
import { obtenerAsignacion } from "@/modules/asignaciones/queries";

export const dynamic = "force-dynamic";

export default async function AsignacionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const a = await obtenerAsignacion(id);
  if (!a) notFound();
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  const km = a.vehiculos?.km_actual ?? 0;
  return (
    <div className="max-w-xl space-y-6">
      <div><Link href="/asignaciones" className="text-sm underline">← Asignaciones</Link>
        <Titulo accion={<Insignia tono={a.estado === "en_curso" ? "ok" : a.estado === "cancelada" ? "mal" : "neutro"}>{a.estado.replace("_", " ")}</Insignia>}>
          {a.vehiculos?.patente} · {a.choferes?.apellido}, {a.choferes?.nombre}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="font-medium">Tipo</dt><dd>{a.tipo}</dd>
        <dt className="font-medium">Inicio</dt><dd>{formatoFechaHora(a.inicio)}</dd>
        <dt className="font-medium">Fin</dt><dd>{formatoFechaHora(a.fin)}</dd>
        <dt className="font-medium">Km salida / llegada</dt><dd>{a.km_inicio ?? "—"} / {a.km_fin ?? "—"}</dd>
        <dt className="font-medium">Servicio</dt><dd>{a.servicios_funebres ? <Link href={`/servicios/${a.servicio_id}`} className="underline">{a.servicios_funebres.numero}</Link> : a.referencia_servicio ?? "—"}</dd>
        <dt className="font-medium">Observaciones</dt><dd>{a.observaciones ?? "—"}</dd>
      </dl>
      {escribe && a.estado === "programada" && (
        <>
          <form action={iniciarAsignacion.bind(null, id)} className="flex flex-wrap items-end gap-3">
            <Campo label="Km de salida" nombre="km" tipo="number" modo="numeric" paso="1" defecto={km} requerido ayuda={`Último km registrado: ${km.toLocaleString("es-AR")}`} />
            <Boton>Iniciar</Boton>
          </form>
          <form action={cancelarAsignacion.bind(null, id)}><Boton peligro>Cancelar asignación</Boton></form>
        </>
      )}
      {escribe && a.estado === "en_curso" && (
        <form action={cerrarAsignacion.bind(null, id)} className="flex flex-wrap items-end gap-3">
          <Campo label="Km de llegada" nombre="km" tipo="number" modo="numeric" paso="1" defecto={km} requerido ayuda={`Último km registrado: ${km.toLocaleString("es-AR")}`} />
          <Boton>Cerrar</Boton>
        </form>
      )}
      {escribe && (
        <form action={anularAsignacion.bind(null, id)} className="flex flex-wrap items-end gap-3 border-t border-black/10 pt-6 dark:border-white/15">
          <Campo label="Anular (carga errónea) — motivo" nombre="motivo" requerido /><Boton peligro>Anular</Boton>
        </form>
      )}
    </div>
  );
}
