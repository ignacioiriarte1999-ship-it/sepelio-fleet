import Link from "next/link";
import { Filtros } from "@/components/Filtros";
import { Aviso, Insignia, Titulo, enlacePrincipal } from "@/components/ui";
import { filtrarGastos, texto, unoDe } from "@/lib/filtros";
import { formatoFecha } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { listarGastos } from "@/modules/gastos/queries";

export const dynamic = "force-dynamic";
const tono = { pendiente: "aviso", aprobado: "ok", rechazado: "mal" } as const;
const ESTADOS = ["pendiente", "aprobado", "rechazado"] as const;
const ESTADOS_OPC: [string, string][] = [["pendiente", "Pendiente"], ["aprobado", "Aprobado"], ["rechazado", "Rechazado"]];

export default async function GastosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; estado?: string; q?: string }> }) {
  await exigirRol("admin", "gerente", "operador");
  const q = await searchParams;
  const estado = unoDe(ESTADOS, q.estado);
  const { filas: todos, total } = await listarGastos({ estado });
  const fq = texto(q.q);
  const gastos = filtrarGastos(todos, fq);
  return (
    <>
      <Titulo accion={<Link href="/gastos/nuevo" className={enlacePrincipal}>Nuevo gasto</Link>}>Gastos</Titulo>
      <Filtros ruta="/gastos" q={fq} buscar="Buscar por descripción, categoría, patente o proveedor" total={total} cargadas={todos.length} mostrados={gastos.length}
        selectores={[{ nombre: "estado", label: "Estado", valor: estado ?? "", opciones: ESTADOS_OPC }]} />
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="tarjetas w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Fecha</th><th>Descripción</th><th className="hidden sm:table-cell">Categoría</th><th className="hidden sm:table-cell">Imputación</th><th>Importe</th><th>Estado</th></tr></thead>
          <tbody>
            {gastos.map((g) => (
              <tr key={g.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2">{formatoFecha(g.fecha)}</td>
                <td data-label="Descripción"><Link href={`/gastos/${g.id}`} className="underline">{g.descripcion}</Link></td>
                <td data-label="Categoría">{g.categorias_gasto?.nombre}</td>
                <td data-label="Imputación">{g.tipo_gasto === "general" ? <Insignia tono="neutro">general</Insignia> : g.vehiculos?.patente ?? "—"}</td>
                <td data-label="Importe">${g.importe.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[g.estado_aprobacion]}>{g.estado_aprobacion}</Insignia></td>
              </tr>
            ))}
            {gastos.length === 0 && <tr><td colSpan={6} className="py-6 text-center opacity-60">{todos.length === 0 ? "Sin gastos." : "Ningún gasto coincide con el filtro."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
