import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace } from "@/components/ui";
import { BotonImprimir } from "@/components/BotonImprimir";
import { formatoFechaHora, hoyAR } from "@/lib/fechas";
import { decimal, entero, mesDe, moneda, rangoMeses, totalesServicios } from "@/lib/kpi";
import { exigirRol } from "@/lib/sesion";
import { informeServicios } from "@/modules/informes/queries";
import { TIPOS_SERVICIO } from "@/modules/servicios/schemas";

export const dynamic = "force-dynamic";
const tipoTxt = Object.fromEntries(TIPOS_SERVICIO);

export default async function InformeServiciosPage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  await exigirRol("admin", "gerente");
  const q = await searchParams;
  const hoy = hoyAR();
  const rango = rangoMeses(q.desde, q.hasta) ?? rangoMeses(mesDe(hoy, 2), mesDe(hoy, 0))!;
  const d = rango.desde.slice(0, 7), h = rango.hasta.slice(0, 7);
  const { filas, error } = await informeServicios(rango.desde, rango.hasta);
  const t = totalesServicios(filas);
  return (
    <>
      <Titulo accion={<div className="no-print flex gap-2"><a href={`/api/informes/servicios?desde=${d}&hasta=${h}`} className={enlace}>Exportar CSV</a><BotonImprimir /></div>}>Costo por servicio · {d} a {h}</Titulo>
      <form className="no-print mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">Desde<input name="desde" type="month" defaultValue={d} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25" /></label>
        <label className="flex flex-col gap-1">Hasta<input name="hasta" type="month" defaultValue={h} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25" /></label>
        <button className="rounded bg-[var(--acento)] px-3 py-1.5 text-white">Ver</button>
      </form>
      {error && <Aviso error={error} />}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20">
            <th className="py-2">Servicio</th><th>Tipo</th><th>Inicio</th><th>Veh.</th><th>Km</th><th>Combustible</th><th>Directos</th><th>Generales</th><th>Total</th><th>$/km</th></tr></thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.servicio_id} className="border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/servicios/${f.servicio_id}`} className="underline">{f.numero}</Link> {f.estado !== "finalizado" && <Insignia tono={f.estado === "cancelado" ? "mal" : "aviso"}>{f.estado.replace("_", " ")}</Insignia>}</td>
                <td>{tipoTxt[f.tipo]}</td><td>{formatoFechaHora(f.inicio)}</td><td>{f.vehiculos_usados}</td><td>{entero(f.km_recorridos)}</td>
                <td>{moneda(f.costo_combustible)}</td><td>{moneda(f.costo_gasto_directo)}</td><td>{moneda(f.costo_gasto_general)}</td>
                <td><strong>{moneda(f.costo_total)}</strong></td><td>{f.costo_por_km === null ? "—" : moneda(f.costo_por_km)}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2">TOTAL ({t.servicios})</td><td /><td /><td /><td>{entero(t.km_recorridos)}</td><td>{moneda(t.costo_combustible)}</td>
              <td>{moneda(t.costo_gasto_directo)}</td><td>{moneda(t.costo_gasto_general)}</td><td>{moneda(t.costo_total)}</td><td>{t.costo_por_km === null ? "—" : moneda(t.costo_por_km)}</td>
            </tr>
            {filas.length === 0 && !error && <tr><td colSpan={10} className="py-6 text-center opacity-60">Sin servicios en el período.</td></tr>}
          </tbody>
        </table>
      </div>
      {t.costo_promedio !== null && <p className="mt-3 text-sm">Costo promedio por servicio: <strong>{moneda(t.costo_promedio)}</strong> · horas promedio: {decimal(filas.filter((f) => f.horas !== null).reduce((a, f) => a + (f.horas ?? 0), 0) / Math.max(1, filas.filter((f) => f.horas !== null).length))}</p>}
      <div className="mt-4 space-y-1 text-xs opacity-70">
        <p><strong>Cómo se calcula.</strong> Entran los servicios no anulados cuyo inicio cae en los meses elegidos (hora argentina). El costo incluye <em>todo</em> lo imputado a cada servicio, aunque se haya cargado en otro mes: el <strong>combustible</strong> cargado mientras el vehículo estuvo asignado al servicio (un vehículo no puede estar en dos asignaciones a la vez, así que cada carga va a un solo servicio), los <strong>gastos directos aprobados</strong> y la <strong>parte de gastos generales</strong> con distribución a servicios confirmada. Km: suma de las asignaciones cerradas. $/km = total ÷ km.</p>
        <p>Un gasto general se distribuye a vehículos <em>o</em> a servicios, nunca a ambos: por eso no se cuenta dos veces. Los costos de mantenimiento no se imputan a servicios (son del vehículo). Para ver qué compone cada cifra, abrí el servicio.</p>
      </div>
    </>
  );
}
