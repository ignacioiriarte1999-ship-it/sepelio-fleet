import Link from "next/link";
import { PrevistaShell } from "@/components/previa/PrevistaShell";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { exigirDesarrollo, rolDe, vehiculosDeMuestra } from "@/lib/vista-previa";

export const dynamic = "force-dynamic";
const tono = { activo: "ok", en_taller: "aviso", fuera_de_servicio: "neutro", baja: "mal" } as const;

export default async function PreviaListado({ searchParams }: { searchParams: Promise<{ rol?: string }> }) {
  exigirDesarrollo();
  const rol = rolDe((await searchParams).rol);
  return (
    <PrevistaShell rol={rol} ruta="/vista-previa/listado">
      <Titulo accion={<Link href="/vista-previa/formulario" className={enlacePrincipal}>Nuevo vehículo</Link>}>Vehículos</Titulo>
      <div className="mb-4"><Aviso ok="Vehículo creado" /></div>
      <div className="overflow-x-auto">
        <table>
          <thead><tr><th>Patente</th><th>Tipo</th><th>Unidad</th><th className="text-right">Km</th><th>Estado</th></tr></thead>
          <tbody>
            {vehiculosDeMuestra.map((v) => (
              <tr key={v.id}>
                <td className="font-medium"><Link href="/vista-previa/formulario">{v.patente}</Link></td><td>{v.tipo}</td><td>{v.unidad}</td>
                <td className="text-right">{v.km.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[v.estado]}>{v.estado.replace(/_/g, " ")}</Insignia></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrevistaShell>
  );
}
