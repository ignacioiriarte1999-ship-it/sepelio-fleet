import Link from "next/link";
import { z } from "zod";
import { Titulo } from "@/components/ui";
import { BotonImprimir } from "@/components/BotonImprimir";
import { formatoFecha } from "@/lib/fechas";
import { moneda, rangoMeses } from "@/lib/kpi";
import { exigirRol } from "@/lib/sesion";
import { enlaceOrigen } from "@/modules/informes/enlaces";
import { detalleCostos, patentesPorId, TIPOS_COSTO } from "@/modules/informes/queries";

export const dynamic = "force-dynamic";
const ETIQUETA: Record<string, string> = { combustible: "Combustible", mantenimiento: "Mantenimiento", gasto_directo: "Gastos directos", gasto_general: "Gastos generales (partes)" };

export default async function DetallePage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; vehiculo?: string; tipo?: string }> }) {
  await exigirRol("admin", "gerente");
  const q = await searchParams;
  const rango = rangoMeses(q.desde, q.hasta);
  const vehiculo = z.string().uuid().safeParse(q.vehiculo).success ? q.vehiculo! : null;
  const tipo = (TIPOS_COSTO as readonly string[]).includes(q.tipo ?? "") ? q.tipo! : null;
  if (!rango) return <><Titulo>Detalle de costos</Titulo><p className="text-sm">Período inválido.</p></>;
  const filas = await detalleCostos({ desde: rango.desde, hasta: rango.hasta, vehiculoId: vehiculo, tipo });
  const patentes = await patentesPorId(filas.map((f) => f.vehiculo_id));
  const total = filas.reduce((s, f) => s + Math.round(f.importe * 100), 0) / 100;
  const d = rango.desde.slice(0, 7), h = rango.hasta.slice(0, 7);
  const volver = `/informes/flota?desde=${d}&hasta=${h}`;
  return (
    <>
      <Titulo accion={<div className="no-print flex gap-2"><a href={`/api/informes/detalle?desde=${d}&hasta=${h}${vehiculo ? `&vehiculo=${vehiculo}` : ""}${tipo ? `&tipo=${tipo}` : ""}`} className="rounded border border-black/20 px-3 py-1.5 text-sm dark:border-white/25">Exportar CSV</a><BotonImprimir /></div>}>
        Detalle de costos · {d} a {h}
      </Titulo>
      <p className="mb-3 text-sm"><Link href={volver} className="no-print underline">← Informe de flota</Link>{vehiculo && <> · {patentes[vehiculo] ?? "vehículo"}</>}{tipo && <> · {ETIQUETA[tipo]}</>}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Fecha</th><th className={vehiculo ? "hidden sm:table-cell" : ""}>Vehículo</th><th className={tipo ? "hidden sm:table-cell" : ""}>Concepto</th><th>Descripción</th><th>Importe</th></tr></thead>
          <tbody>
            {filas.map((f) => (
              <tr key={`${f.tipo}-${f.origen_id}`} className="border-b border-black/5 dark:border-white/10">
                <td className="py-2">{formatoFecha(f.fecha)}</td><td className={vehiculo ? "hidden sm:table-cell" : ""}>{patentes[f.vehiculo_id] ?? "—"}</td><td className={tipo ? "hidden sm:table-cell" : ""}>{f.categoria}</td>
                <td><Link href={enlaceOrigen(f.tipo, f.enlace_id)} className="underline">{f.descripcion}</Link></td><td>{moneda(f.importe)}</td>
              </tr>
            ))}
            <tr className="font-semibold"><td className="py-2" colSpan={4}>Total ({filas.length} registros)</td><td>{moneda(total)}</td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
