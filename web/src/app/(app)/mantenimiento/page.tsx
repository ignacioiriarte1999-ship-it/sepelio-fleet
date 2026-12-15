import Link from "next/link";
import { Filtros } from "@/components/Filtros";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { filtrarOrdenes, texto } from "@/lib/filtros";
import { formatoFecha } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarOrdenes } from "@/modules/mantenimiento/queries";

export const dynamic = "force-dynamic";
const tono = { abierta: "aviso", en_taller: "aviso", cerrada: "ok", cancelada: "neutro" } as const;

export default async function MantenimientoPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; estado?: string; tipo?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador");
  const q = await searchParams;
  const { filas: todas, total } = await listarOrdenes();
  const [fq, festado, ftipo] = [texto(q.q), texto(q.estado), texto(q.tipo)];
  const ordenes = filtrarOrdenes(todas, { q: fq, estado: festado, tipo: ftipo });
  return (
    <>
      <Titulo accion={<div className="flex gap-2"><Link href="/mantenimiento/planes" className={enlace}>Planes</Link>
        {puede(perfil.rol, ESCRITURA_FLOTA) && <Link href="/mantenimiento/nueva" className={enlacePrincipal}>Nueva orden</Link>}</div>}>Mantenimiento</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <Filtros ruta="/mantenimiento" q={fq} buscar="Buscar por patente, descripción o proveedor" total={total} cargadas={todas.length} mostrados={ordenes.length}
        selectores={[
          { nombre: "estado", label: "Estado", valor: festado, opciones: [["abierta", "Abierta"], ["en_taller", "En taller"], ["cerrada", "Cerrada"], ["cancelada", "Cancelada"]] },
          { nombre: "tipo", label: "Tipo", valor: ftipo, opciones: [["preventivo", "Preventivo"], ["correctivo", "Correctivo"]] },
        ]} />
      <div className="overflow-x-auto">
        <table className="tarjetas w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Vehículo</th><th>Tipo</th><th>Descripción</th><th>Ingreso</th><th>Egreso</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {ordenes.map((o) => (
              <tr key={o.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/mantenimiento/${o.id}`} className="underline">{o.vehiculos?.patente ?? "—"}</Link></td>
                <td data-label="Tipo">{o.tipo}</td><td data-label="Descripción" className="max-w-64 truncate">{o.descripcion}</td>
                <td data-label="Ingreso">{formatoFecha(o.fecha_ingreso)}</td><td data-label="Egreso">{formatoFecha(o.fecha_egreso)}</td>
                <td data-label="Total">${o.total.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[o.estado]}>{o.estado.replace("_", " ")}</Insignia></td>
              </tr>
            ))}
            {ordenes.length === 0 && <tr><td colSpan={7} className="py-6 text-center opacity-60">{todas.length === 0 ? "Sin órdenes de mantenimiento." : "Ninguna orden coincide con el filtro."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
