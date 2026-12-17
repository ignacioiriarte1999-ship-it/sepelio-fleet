import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Seleccion, Titulo } from "@/components/ui";
import { formatoFecha, formatoFechaHora } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarChoferes } from "@/modules/choferes/queries";
import { actualizarNovedad, anularNovedad, cambiarEstadoNovedad } from "@/modules/novedades/actions";
import { FormNovedadEdicion } from "@/modules/novedades/components/FormNovedadEdicion";
import { historialNovedad, obtenerNovedad } from "@/modules/novedades/queries";
import { ESTADOS_NOVEDAD } from "@/modules/novedades/schemas";

export const dynamic = "force-dynamic";

export default async function NovedadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const n = await obtenerNovedad(id);
  if (!n) notFound();
  const historial = await historialNovedad(id);
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  const choferes: [string, string][] = escribe
    ? (await listarChoferes()).map((c) => [c.id, `${c.apellido}, ${c.nombre}`])
    : [];
  return (
    <div className="max-w-xl space-y-6">
      <div><Link href="/novedades" className="text-sm underline">← Novedades</Link>
        <Titulo accion={<Insignia tono={n.estado === "cerrada" || n.estado === "resuelta" ? "ok" : "aviso"}>{n.estado.replace("_", " ")}</Insignia>}>{n.vehiculos?.patente} · {n.tipo}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="font-medium">Severidad</dt><dd>{n.severidad}</dd>
        <dt className="font-medium">Fecha</dt><dd>{formatoFechaHora(n.fecha_hora)}</dd>
        <dt className="font-medium">Chofer</dt><dd>{n.choferes ? `${n.choferes.apellido}, ${n.choferes.nombre}` : "—"}</dd>
        <dt className="font-medium">Km</dt><dd>{n.km ?? "—"}</dd>
        <dt className="font-medium">Descripción</dt><dd>{n.descripcion}</dd>
        {n.monto !== null && <><dt className="font-medium">Monto</dt><dd>${Number(n.monto).toLocaleString("es-AR")} {n.vencimiento_pago && `(vence ${formatoFecha(n.vencimiento_pago)})`}</dd></>}
        <dt className="font-medium">Resolución</dt><dd>{n.resolucion ?? "—"}</dd>
      </dl>
      {escribe && (
        <details className="rounded-[var(--radio)] border border-[var(--linea)] p-3">
          <summary className="cursor-pointer text-sm font-medium">Corregir los datos de la novedad</summary>
          <p className="mb-3 mt-2 text-xs text-[var(--tinta-2)]">
            El vehículo, la fecha y el kilometraje no se pueden cambiar: el km ya quedó registrado en
            el odómetro del vehículo. Si alguno de esos está mal, anulá la novedad y cargala de nuevo.
          </p>
          <FormNovedadEdicion accion={actualizarNovedad.bind(null, id)} n={n} choferes={choferes} />
        </details>
      )}
      <section><h2 className="mb-1 font-semibold">Historial</h2>
        <ul className="space-y-1 text-sm">{historial.map((h) => <li key={h.id}>{formatoFechaHora(h.creado_at)} · {h.estado_anterior ? `${h.estado_anterior} → ` : "creada como "}<strong>{h.estado_nuevo}</strong></li>)}</ul></section>
      {escribe && (
        <>
          <form action={cambiarEstadoNovedad.bind(null, id)} className="grid gap-3 border-t border-black/10 pt-6 dark:border-white/15">
            <Seleccion label="Nuevo estado" nombre="estado" defecto={n.estado} opciones={ESTADOS_NOVEDAD.map((e): [string, string] => [e, e.replace("_", " ")])} />
            <Campo label="Resolución (obligatoria al resolver o cerrar)" nombre="resolucion" defecto={n.resolucion} />
            <div><Boton>Actualizar</Boton></div>
          </form>
          <form action={anularNovedad.bind(null, id)} className="flex flex-wrap items-end gap-3"><Campo label="Anular — motivo" nombre="motivo" requerido /><Boton peligro>Anular</Boton></form>
        </>
      )}
    </div>
  );
}
