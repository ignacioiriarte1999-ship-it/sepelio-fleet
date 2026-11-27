import { Aviso, Titulo } from "@/components/ui";
import { BotonImprimir } from "@/components/BotonImprimir";
import { hoyAR } from "@/lib/fechas";
import { mesDe, moneda, rangoMeses } from "@/lib/kpi";
import { exigirRol } from "@/lib/sesion";
import { novedadesPorChofer } from "@/modules/informes/queries";

export const dynamic = "force-dynamic";

export default async function InformeChoferesPage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  await exigirRol("admin", "gerente");
  const q = await searchParams;
  const hoy = hoyAR();
  const rango = rangoMeses(q.desde, q.hasta) ?? rangoMeses(mesDe(hoy, 2), mesDe(hoy, 0))!;
  const d = rango.desde.slice(0, 7), h = rango.hasta.slice(0, 7);
  const { filas, error } = await novedadesPorChofer(rango.desde, rango.hasta);
  return (
    <>
      <Titulo accion={<BotonImprimir />}>Multas, siniestros e incidentes · {d} a {h}</Titulo>
      <form className="no-print mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">Desde<input name="desde" type="month" defaultValue={d} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25" /></label>
        <label className="flex flex-col gap-1">Hasta<input name="hasta" type="month" defaultValue={h} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25" /></label>
        <button className="rounded bg-[var(--acento)] px-3 py-1.5 text-white">Ver</button>
      </form>
      {error && <Aviso error={error} />}
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Chofer</th><th>Multas</th><th>Siniestros</th><th>Incidentes</th><th>Importe</th></tr></thead>
        <tbody>
          {filas.map((f) => <tr key={f.chofer_id} className="border-b border-black/5 dark:border-white/10"><td className="py-2 font-medium">{f.chofer}</td><td>{f.multas}</td><td>{f.siniestros}</td><td>{f.incidentes}</td><td>{moneda(f.monto_total)}</td></tr>)}
          {filas.length === 0 && !error && <tr><td colSpan={5} className="py-6 text-center opacity-60">Sin novedades de este tipo en el período.</td></tr>}
        </tbody>
      </table>
      <p className="mt-4 text-xs opacity-70">Cuenta novedades vigentes (no anuladas) con chofer asignado. Datos de personas: uso interno, solo admin y gerente.</p>
    </>
  );
}
