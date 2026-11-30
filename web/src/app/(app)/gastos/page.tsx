import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { formatoFecha } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { listarGastos } from "@/modules/gastos/queries";

export const dynamic = "force-dynamic";
const tono = { pendiente: "aviso", aprobado: "ok", rechazado: "mal" } as const;
const ESTADOS = ["pendiente", "aprobado", "rechazado"];

export default async function GastosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; estado?: string }> }) {
  await exigirRol("admin", "gerente", "operador");
  const q = await searchParams;
  const estado = ESTADOS.includes(q.estado ?? "") ? q.estado : undefined;
  const gastos = await listarGastos({ estado });
  return (
    <>
      <Titulo accion={<Link href="/gastos/nuevo" className={enlacePrincipal}>Nuevo gasto</Link>}>Gastos</Titulo>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <Link href="/gastos" className={`${enlace} ${!estado ? "font-semibold" : ""}`}>Todos</Link>
        {ESTADOS.map((e) => <Link key={e} href={`/gastos?estado=${e}`} className={`${enlace} ${estado === e ? "font-semibold" : ""}`}>{e}s</Link>)}
      </div>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Fecha</th><th>Descripción</th><th className="hidden sm:table-cell">Categoría</th><th className="hidden sm:table-cell">Imputación</th><th>Importe</th><th>Estado</th></tr></thead>
          <tbody>
            {gastos.map((g) => (
              <tr key={g.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2">{formatoFecha(g.fecha)}</td>
                <td><Link href={`/gastos/${g.id}`} className="underline">{g.descripcion}</Link></td>
                <td className="hidden sm:table-cell">{g.categorias_gasto?.nombre}</td>
                <td className="hidden sm:table-cell">{g.tipo_gasto === "general" ? <Insignia tono="neutro">general</Insignia> : g.vehiculos?.patente ?? "—"}</td>
                <td>${g.importe.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[g.estado_aprobacion]}>{g.estado_aprobacion}</Insignia></td>
              </tr>
            ))}
            {gastos.length === 0 && <tr><td colSpan={6} className="py-6 text-center opacity-60">Sin gastos.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
