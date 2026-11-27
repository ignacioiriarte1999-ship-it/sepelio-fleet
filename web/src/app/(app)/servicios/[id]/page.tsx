import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Seleccion, Titulo, enlace } from "@/components/ui";
import { ahoraLocalAR, formatoFecha, formatoFechaHora } from "@/lib/fechas";
import { moneda } from "@/lib/kpi";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { enlaceOrigen } from "@/modules/informes/enlaces";
import { actualizarServicio, anularServicio, cancelarServicio, finalizarServicio, iniciarServicio } from "@/modules/servicios/actions";
import { asignacionesDeServicio, costosDeServicio, obtenerServicio } from "@/modules/servicios/queries";
import { AVISO_PRIVACIDAD, TIPOS_SERVICIO } from "@/modules/servicios/schemas";

export const dynamic = "force-dynamic";
const tipoTxt = Object.fromEntries(TIPOS_SERVICIO);
const ETQ: Record<string, string> = { combustible: "Combustible", gasto_directo: "Gastos directos", gasto_general: "Parte de gastos generales" };
/** Convierte un instante ISO a «AAAA-MM-DDTHH:mm» en hora argentina (valor de un datetime-local). */
const aLocal = (iso: string | null) => (iso ? ahoraLocalAR(new Date(iso)) : "");

export default async function ServicioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const s = await obtenerServicio(id);
  if (!s) notFound();
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  const verCostos = perfil.rol === "admin" || perfil.rol === "gerente";
  const cerrado = s.estado === "finalizado" || s.estado === "cancelado";
  const [asignaciones, costos] = await Promise.all([asignacionesDeServicio(id), verCostos ? costosDeServicio(id) : Promise.resolve([])]);
  const kmServicio = asignaciones.filter((a) => a.estado === "cerrada").reduce((t, a) => t + ((a.km_fin ?? 0) - (a.km_inicio ?? 0)), 0);
  const porTipo = (t: string) => costos.filter((c) => c.tipo === t).reduce((acc, c) => acc + Math.round(c.importe * 100), 0) / 100;
  const total = costos.reduce((acc, c) => acc + Math.round(c.importe * 100), 0) / 100;

  return (
    <div className="max-w-3xl space-y-8">
      <div><Link href="/servicios" className="text-sm underline">← Servicios</Link>
        <Titulo accion={<Insignia tono={s.estado === "en_curso" ? "ok" : s.estado === "cancelado" ? "mal" : "neutro"}>{s.estado.replace("_", " ")}</Insignia>}>Servicio {s.numero}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="font-medium">Tipo</dt><dd>{tipoTxt[s.tipo]}</dd>
        <dt className="font-medium">Inicio</dt><dd>{formatoFechaHora(s.inicio)}</dd>
        <dt className="font-medium">Fin</dt><dd>{formatoFechaHora(s.fin)}</dd>
        <dt className="font-medium">Origen</dt><dd>{s.origen ?? "—"}</dd>
        <dt className="font-medium">Destino</dt><dd>{s.destino ?? "—"}</dd>
        <dt className="font-medium">Observaciones</dt><dd>{s.observaciones ?? "—"}</dd>
      </dl>

      {escribe && s.estado === "programado" && (
        <form action={iniciarServicio.bind(null, id)}><Boton>Iniciar servicio</Boton></form>
      )}
      {escribe && s.estado === "en_curso" && (
        <form action={finalizarServicio.bind(null, id)} className="flex flex-wrap items-end gap-3">
          <Campo label="Hora de fin" nombre="fin" tipo="datetime-local" defecto={ahoraLocalAR()} requerido />
          <Boton>Finalizar servicio</Boton>
          <span className="text-xs opacity-60">Antes hay que cerrar las asignaciones en curso.</span>
        </form>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Vehículos y choferes</h2>
          {escribe && !cerrado && <Link href={`/asignaciones/nueva?servicio=${id}`} className={enlace}>Asignar vehículo y chofer</Link>}</div>
        <ul className="space-y-1 text-sm">
          {asignaciones.map((a) => (
            <li key={a.id} className="flex flex-wrap gap-3">
              <Link href={`/asignaciones/${a.id}`} className="font-medium underline">{a.vehiculos?.patente}</Link>
              <span>{a.choferes ? `${a.choferes.apellido}, ${a.choferes.nombre}` : "—"}</span>
              <span>{formatoFechaHora(a.inicio)} → {formatoFechaHora(a.fin)}</span>
              {a.km_inicio !== null && <span>{a.km_inicio} → {a.km_fin ?? "…"} km</span>}
              <Insignia tono={a.estado === "en_curso" ? "ok" : a.estado === "cancelada" ? "mal" : "neutro"}>{a.estado.replace("_", " ")}</Insignia>
            </li>
          ))}
          {asignaciones.length === 0 && <li className="opacity-60">Todavía no tiene vehículos asignados.</li>}
        </ul>
      </section>

      {verCostos && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Costos del servicio</h2>
            {!cerrado && <Link href={`/gastos/nuevo?servicio=${id}`} className={enlace}>Cargar gasto del servicio</Link>}</div>
          <p className="text-sm">
            Total <strong>{moneda(total)}</strong> · Combustible {moneda(porTipo("combustible"))} · Gastos directos {moneda(porTipo("gasto_directo"))} · Partes de generales {moneda(porTipo("gasto_general"))}
            {kmServicio > 0 && <> · {kmServicio.toLocaleString("es-AR")} km → {moneda(total / kmServicio)}/km</>}
          </p>
          <ul className="space-y-1 text-sm">
            {costos.map((c) => (
              <li key={`${c.tipo}-${c.origen_id}`} className="flex flex-wrap gap-3">
                <span className="w-24">{formatoFecha(c.fecha)}</span><span className="w-44">{ETQ[c.tipo] ?? c.tipo}</span>
                <Link href={enlaceOrigen(c.tipo, c.enlace_id)} className="flex-1 underline">{c.descripcion}</Link><span>{moneda(c.importe)}</span>
              </li>
            ))}
            {costos.length === 0 && <li className="opacity-60">Sin costos imputados todavía.</li>}
          </ul>
          <p className="text-xs opacity-60">Incluye el combustible cargado mientras el vehículo estuvo asignado a este servicio, los gastos directos aprobados y la parte de gastos generales distribuida a servicios.</p>
        </section>
      )}

      {escribe && !cerrado && (
        <section className="space-y-3 border-t border-black/10 pt-6 dark:border-white/15">
          <h2 className="text-lg font-semibold">Editar datos</h2>
          <form action={actualizarServicio.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
            <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_SERVICIO} defecto={s.tipo} />
            <span />
            <Campo label="Inicio" nombre="inicio" tipo="datetime-local" defecto={aLocal(s.inicio)} requerido />
            <Campo label="Fin previsto" nombre="fin" tipo="datetime-local" defecto={aLocal(s.fin)} />
            <Campo label="Origen" nombre="origen" defecto={s.origen} />
            <Campo label="Destino" nombre="destino" defecto={s.destino} />
            <label className="flex flex-col gap-1 text-sm sm:col-span-2"><span>Observaciones</span>
              <textarea name="observaciones" rows={3} maxLength={500} defaultValue={s.observaciones ?? ""} className="rounded border border-black/20 bg-transparent px-3 py-2 text-sm dark:border-white/25" />
              <span className="text-xs text-amber-700 dark:text-amber-300">{AVISO_PRIVACIDAD}</span></label>
            <div className="sm:col-span-2"><Boton>Guardar</Boton></div>
          </form>
          <form action={cancelarServicio.bind(null, id)} className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="confirmar" value="si" /> Confirmo cancelar (libera los vehículos y choferes programados)</label>
            <Boton peligro>Cancelar servicio</Boton>
          </form>
        </section>
      )}

      {escribe && (
        <form action={anularServicio.bind(null, id)} className="flex flex-wrap items-end gap-3 border-t border-black/10 pt-6 dark:border-white/15">
          <Campo label="Anular (carga errónea) — motivo" nombre="motivo" requerido /><Boton peligro>Anular</Boton>
        </form>
      )}
    </div>
  );
}
