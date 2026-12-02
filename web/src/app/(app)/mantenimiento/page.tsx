import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { formatoFecha } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarOrdenes } from "@/modules/mantenimiento/queries";

export const dynamic = "force-dynamic";
const tono = { abierta: "aviso", en_taller: "aviso", cerrada: "ok", cancelada: "neutro" } as const;

export default async function MantenimientoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador");
  const q = await searchParams;
  const ordenes = await listarOrdenes();
  return (
    <>
      <Titulo accion={<div className="flex gap-2"><Link href="/mantenimiento/planes" className={enlace}>Planes</Link>
        {puede(perfil.rol, ESCRITURA_FLOTA) && <Link href="/mantenimiento/nueva" className={enlacePrincipal}>Nueva orden</Link>}</div>}>Mantenimiento</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="oc-2 oc-3 oc-5 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Vehículo</th><th>Tipo</th><th>Descripción</th><th>Ingreso</th><th>Egreso</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {ordenes.map((o) => (
              <tr key={o.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/mantenimiento/${o.id}`} className="underline">{o.vehiculos?.patente ?? "—"}</Link></td>
                <td>{o.tipo}</td><td className="max-w-64 truncate">{o.descripcion}</td>
                <td>{formatoFecha(o.fecha_ingreso)}</td><td>{formatoFecha(o.fecha_egreso)}</td>
                <td>${o.total.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[o.estado]}>{o.estado.replace("_", " ")}</Insignia></td>
              </tr>
            ))}
            {ordenes.length === 0 && <tr><td colSpan={7} className="py-6 text-center opacity-60">Sin órdenes de mantenimiento.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
