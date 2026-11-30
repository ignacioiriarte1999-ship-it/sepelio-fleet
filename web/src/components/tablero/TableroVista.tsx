import Link from "next/link";
import { Icono } from "@/components/Iconos";
import { Insignia, Seccion } from "@/components/ui";
import { formatoFechaLarga, formatoMes } from "@/lib/fechas";
import { decimal, entero, moneda } from "@/lib/kpi";
import { construirAgenda, plural, segmentosFlota } from "@/lib/tablero";
import type { ResumenOperativo } from "@/modules/informes/queries";
import type { RolUsuario } from "@/types/database";

export interface FinanzasTablero {
  mes: string;                      // AAAA-MM
  total: number; previo: number | null; variacion: number | null;
  costoPorKm: number | null; kmRecorridos: number; kmPorLitro: number | null; disponibilidad: number | null;
}
export interface DatosTablero {
  rol: RolUsuario; hoy: string; resumen: ResumenOperativo;
  finanzas: FinanzasTablero | null; cumplimientoPct: number | null;
}

const colorTono = { mal: "var(--peligro)", aviso: "var(--aviso)", neutro: "var(--neutro)" } as const;

/** Un dato con su rótulo: cifra en serif, rótulo en texto corriente. */
function Dato({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-[var(--tinta-2)]">{rotulo}</dt>
      <dd className="serif mt-0.5 text-[1.55rem] font-semibold leading-tight">{valor}</dd>
      {nota && <dd className="mt-0.5 text-xs text-[var(--tinta-2)]">{nota}</dd>}
    </div>
  );
}

export function TableroVista({ datos }: { datos: DatosTablero }) {
  const { rol, hoy, resumen: r, finanzas: f, cumplimientoPct } = datos;
  const agenda = construirAgenda(r, rol, cumplimientoPct);
  const flota = segmentosFlota(r);
  const requierenAccion = agenda.filter((a) => a.tono !== "neutro").length;

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-[1.65rem]">Tablero</h1>
        <p className="mt-1 text-[var(--tinta-2)] first-letter:uppercase">{formatoFechaLarga(hoy)}</p>
      </header>

      {/* Lo primero que se ve: qué hay que atender hoy, ordenado por urgencia. */}
      <Seccion titulo={requierenAccion > 0 ? `Para atender hoy (${requierenAccion})` : "Para atender hoy"}>
        {agenda.length === 0 ? (
          <p className="rounded-[var(--radio-panel)] bg-[var(--ok-fondo)] px-4 py-3 text-sm">
            <span className="font-medium">Todo en orden.</span> No hay vencimientos, aprobaciones ni revisiones pendientes.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--linea)] overflow-hidden rounded-[var(--radio-panel)] border border-[var(--linea)] bg-[var(--superficie)]">
            {agenda.map((a) => (
              <li key={a.clave}>
                <Link href={a.href} className="group flex items-center gap-3 px-4 py-3 no-underline hover:bg-[var(--superficie-2)] sm:gap-4" style={{ color: "var(--tinta)" }}>
                  <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ background: colorTono[a.tono] }} />
                  <span className="serif w-[4.25rem] shrink-0 whitespace-nowrap text-right text-xl font-semibold leading-none sm:w-24 sm:text-2xl">{a.valor}</span>
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <span className="text-[0.95rem]">{a.texto}</span>
                    <Insignia tono={a.tono === "neutro" ? "neutro" : a.tono}>{a.tono === "mal" ? "Urgente" : a.tono === "aviso" ? "Pendiente" : "Hoy"}</Insignia>
                  </span>
                  <Icono nombre="asignaciones" className="hidden text-[var(--tinta-2)] opacity-0 group-hover:opacity-100 sm:block" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      {/* La pieza de firma: la flota entera en una sola barra. */}
      <Seccion titulo="Estado de la flota" accion={<Link href="/vehiculos" className="text-sm">Ver vehículos</Link>}>
        {flota.total === 0 ? (
          <p className="text-sm text-[var(--tinta-2)]">Todavía no hay vehículos cargados. Empezá por <Link href="/vehiculos/nuevo">dar de alta el primero</Link>.</p>
        ) : (
          <div className="space-y-3">
            <div className="barra-flota" role="img" aria-label={flota.segmentos.map((s) => `${s.etiqueta}: ${s.cantidad}`).join(", ")}>
              {flota.segmentos.map((s) => <span key={s.clave} style={{ flex: s.flex, background: s.color }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {flota.segmentos.map((s) => (
                <li key={s.clave} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full" style={{ background: s.color }} />
                  <span className="serif text-lg font-semibold">{s.cantidad}</span> {s.etiqueta.toLowerCase()}</li>
              ))}
            </ul>
            <p className="text-sm text-[var(--tinta-2)]">
              {r.ordenes_abiertas > 0 && <>{plural(r.ordenes_abiertas, "orden de mantenimiento abierta", "órdenes de mantenimiento abiertas")}. </>}
              {r.servicios_hoy + r.servicios_proximos > 0
                ? <>Servicios: {r.servicios_hoy} hoy y {r.servicios_proximos} en los próximos 7 días. <Link href="/servicios">Ver servicios</Link></>
                : <>Sin servicios programados en los próximos 7 días.</>}
            </p>
          </div>
        )}
      </Seccion>

      {f && (
        <Seccion titulo={`Costos de ${formatoMes(f.mes)}`} accion={<Link href={`/informes/flota?desde=${f.mes}&hasta=${f.mes}`} className="text-sm">Ver el detalle</Link>}>
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            <Dato rotulo="Costo total" valor={moneda(f.total)}
              nota={f.variacion === null ? "Sin un mes anterior para comparar" : `${f.variacion >= 0 ? "+" : "−"}${decimal(Math.abs(f.variacion))} % frente al mes anterior`} />
            <Dato rotulo="Costo por km" valor={f.costoPorKm === null ? "—" : moneda(f.costoPorKm)} nota={`${entero(f.kmRecorridos)} km recorridos`} />
            <Dato rotulo="Rendimiento" valor={f.kmPorLitro === null ? "—" : `${decimal(f.kmPorLitro, 2)} km/l`} nota="De tanque lleno a tanque lleno" />
            <Dato rotulo="Disponibilidad" valor={f.disponibilidad === null ? "—" : `${decimal(f.disponibilidad)} %`} nota="Días fuera del taller" />
          </dl>
          <p className="text-xs text-[var(--tinta-2)]">El mes está en curso: las cifras se completan a medida que se cargan los registros.</p>
        </Seccion>
      )}
    </div>
  );
}

/** Pantalla de inicio del chofer: pocas acciones, grandes y al alcance del pulgar. */
export function InicioChofer({ sinLeer, resolver = (h) => h }: { sinLeer: number; resolver?: (href: string) => string }) {
  const acciones = [
    { href: "/combustible/nueva", icono: "combustible", titulo: "Cargar combustible", detalle: "Kilometraje, litros e importe" },
    { href: "/novedades/nueva", icono: "novedades", titulo: "Reportar una novedad", detalle: "Una falla, un incidente o una multa" },
    { href: "/servicios", icono: "servicios", titulo: "Mis servicios", detalle: "Los servicios en los que estás asignado" },
    { href: "/asignaciones", icono: "asignaciones", titulo: "Mis asignaciones", detalle: "Vehículo y horarios" },
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-[1.65rem]">Hola</h1>
      {sinLeer > 0 && <p className="rounded-[var(--radio)] border-l-4 border-[var(--aviso)] bg-[var(--aviso-fondo)] px-3 py-2 text-sm">Tenés {plural(sinLeer, "aviso sin leer", "avisos sin leer")}. <Link href="/notificaciones">Verlos</Link></p>}
      <ul className="space-y-3">
        {acciones.map((a) => (
          <li key={a.href}>
            <Link href={resolver(a.href)} className="flex min-h-[4.5rem] items-center gap-4 rounded-[var(--radio-panel)] border border-[var(--linea)] bg-[var(--superficie)] px-4 py-3 no-underline hover:bg-[var(--superficie-2)]" style={{ color: "var(--tinta)" }}>
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--lichen)] text-[var(--acento)]"><Icono nombre={a.icono} width={22} height={22} /></span>
              <span><span className="block text-base font-medium">{a.titulo}</span><span className="text-sm text-[var(--tinta-2)]">{a.detalle}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
