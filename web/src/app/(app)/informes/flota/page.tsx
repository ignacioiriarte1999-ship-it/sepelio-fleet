import Link from "next/link";
import { Aviso, Titulo, enlace } from "@/components/ui";
import { BotonImprimir } from "@/components/BotonImprimir";
import { hoyAR } from "@/lib/fechas";
import { decimal, entero, mesDe, moneda, rangoMeses, totalesFlota } from "@/lib/kpi";
import { exigirRol } from "@/lib/sesion";
import { informeFlota } from "@/modules/informes/queries";

export const dynamic = "force-dynamic";

export default async function InformeFlotaPage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  await exigirRol("admin", "gerente");
  const q = await searchParams;
  const hoy = hoyAR();
  const rango = rangoMeses(q.desde, q.hasta) ?? rangoMeses(mesDe(hoy, 2), mesDe(hoy, 0))!;
  const d = rango.desde.slice(0, 7), h = rango.hasta.slice(0, 7);
  const { filas, error } = await informeFlota(rango.desde, rango.hasta);
  const t = totalesFlota(filas);
  const det = (v: string, tipo: string) => `/informes/detalle?desde=${d}&hasta=${h}&vehiculo=${v}&tipo=${tipo}`;
  const cel = (v: number, id: string, tipo: string) => <Link href={det(id, tipo)} className="underline">{moneda(v)}</Link>;

  return (
    <>
      <Titulo accion={<div className="no-print flex gap-2"><a href={`/api/informes/flota?desde=${d}&hasta=${h}`} className={enlace}>Exportar CSV</a><BotonImprimir /></div>}>Flota por vehículo · {d} a {h}</Titulo>
      <form className="no-print mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">Desde<input name="desde" type="month" defaultValue={d} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25" /></label>
        <label className="flex flex-col gap-1">Hasta<input name="hasta" type="month" defaultValue={h} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25" /></label>
        <button className="rounded bg-[var(--acento)] px-3 py-1.5 text-white">Ver</button>
      </form>
      {error && <Aviso error={error} />}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20">
            <th className="py-2">Vehículo</th><th>Km</th><th>Combustible</th><th>Mantenim.</th><th>Directos</th><th>Generales</th><th>Total</th><th>$/km</th><th>km/l</th><th>Disp.</th><th>Inmov. (d)</th></tr></thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.vehiculo_id} className="border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium">{f.patente}</td><td>{entero(f.km_recorridos)}</td>
                <td>{cel(f.costo_combustible, f.vehiculo_id, "combustible")}</td><td>{cel(f.costo_mantenimiento, f.vehiculo_id, "mantenimiento")}</td>
                <td>{cel(f.costo_gasto_directo, f.vehiculo_id, "gasto_directo")}</td><td>{cel(f.costo_gasto_general, f.vehiculo_id, "gasto_general")}</td>
                <td><strong>{moneda(f.costo_total)}</strong></td><td>{f.costo_por_km === null ? "—" : moneda(f.costo_por_km)}</td>
                <td>{decimal(f.km_por_litro, 2)}</td><td>{f.disponibilidad_pct === null ? "—" : `${decimal(f.disponibilidad_pct)} %`}</td><td>{decimal(f.dias_inmovilizacion_prom)}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2">TOTAL</td><td>{entero(t.km_recorridos)}</td><td>{moneda(t.costo_combustible)}</td><td>{moneda(t.costo_mantenimiento)}</td>
              <td>{moneda(t.costo_gasto_directo)}</td><td>{moneda(t.costo_gasto_general)}</td><td>{moneda(t.costo_total)}</td>
              <td>{t.costo_por_km === null ? "—" : moneda(t.costo_por_km)}</td><td>{decimal(t.km_por_litro, 2)}</td>
              <td>{t.disponibilidad_pct === null ? "—" : `${decimal(t.disponibilidad_pct)} %`}</td><td>{decimal(t.dias_inmovilizacion_prom)}</td>
            </tr>
            {filas.length === 0 && !error && <tr><td colSpan={11} className="py-6 text-center opacity-60">Sin vehículos en el período.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 space-y-1 text-xs opacity-70">
        <p><strong>Cómo se calcula.</strong> Km: último km del período menos el último previo (o el primero del período). Costo total: combustible + mantenimiento + gastos directos <em>aprobados</em> + gastos generales con distribución <em>confirmada</em>; excluye lo anulado, rechazado o pendiente. $/km = total ÷ km (vacío si no hubo km). km/l: tramos de tanque lleno a tanque lleno que terminan en el período. Disponibilidad: 1 − días en taller ÷ días vigentes (hasta hoy). Inmovilización: promedio de días de las órdenes cerradas en el período. El mes se determina por hora argentina.</p>
        <p>Tocá un importe para ver los registros que lo componen: la suma del detalle es exactamente esa cifra. Los totales se recalculan en centavos y concilian con la suma de las filas.</p>
      </div>
    </>
  );
}
