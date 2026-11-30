import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { CARGA_COMBUSTIBLE, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { anularCarga } from "@/modules/combustible/actions";
import { listarCargas } from "@/modules/combustible/queries";

export const dynamic = "force-dynamic";

export default async function CombustiblePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer");
  const q = await searchParams;
  const cargas = await listarCargas();
  const puedeCargar = puede(perfil.rol, CARGA_COMBUSTIBLE);
  const puedeAnular = perfil.rol === "admin" || perfil.rol === "operador";
  return (
    <>
      <Titulo accion={puedeCargar ? <Link href="/combustible/nueva" className={enlacePrincipal}>Registrar carga</Link> : null}>Combustible</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Fecha</th><th>Vehículo</th><th className="hidden sm:table-cell">Chofer</th><th>Litros</th><th>Importe</th><th>Km</th><th></th></tr></thead>
          <tbody>
            {cargas.map((c) => (
              <tr key={c.id} className="border-b border-black/5 align-top dark:border-white/10">
                <td className="py-2">{formatoFechaHora(c.fecha_hora)}</td>
                <td className="font-medium">{c.vehiculos?.patente ?? "—"}</td>
                <td className="hidden sm:table-cell">{c.choferes ? `${c.choferes.apellido}, ${c.choferes.nombre}` : "—"}</td>
                <td>{c.litros} {c.tanque_lleno && <Insignia tono="neutro">lleno</Insignia>}</td>
                <td>${c.importe_total.toLocaleString("es-AR")}</td>
                <td>{c.km.toLocaleString("es-AR")} {c.requiere_revision && <span title={c.motivo_revision ?? ""}><Insignia tono="aviso">revisar</Insignia></span>}</td>
                <td>{puedeAnular && (
                  <form action={anularCarga.bind(null, c.id)} className="flex gap-1">
                    <input name="motivo" placeholder="Motivo" required minLength={5} className="w-28 rounded border border-black/20 bg-transparent px-2 py-1 text-xs dark:border-white/25" />
                    <button className="text-xs underline">Anular</button>
                  </form>)}</td>
              </tr>
            ))}
            {cargas.length === 0 && <tr><td colSpan={7} className="py-6 text-center opacity-60">Sin cargas registradas.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
