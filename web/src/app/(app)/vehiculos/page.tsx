import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarVehiculos } from "@/modules/vehiculos/queries";
import { TIPOS_VEHICULO } from "@/modules/vehiculos/schemas";

export const dynamic = "force-dynamic";
const tipoTxt = Object.fromEntries(TIPOS_VEHICULO);
const tono = { activo: "ok", en_taller: "aviso", fuera_de_servicio: "aviso", baja: "mal" } as const;

export default async function VehiculosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const q = await searchParams;
  const vehiculos = await listarVehiculos();
  return (
    <>
      <Titulo accion={puede(perfil.rol, ESCRITURA_FLOTA) ? <Link href="/vehiculos/nuevo" className={enlacePrincipal}>Nuevo vehículo</Link> : null}>Vehículos</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="oc-2 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Patente</th><th>Tipo</th><th>Unidad</th><th>Km</th><th>Estado</th></tr></thead>
          <tbody>
            {vehiculos.map((v) => (
              <tr key={v.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/vehiculos/${v.id}`} className="underline">{v.patente}</Link></td>
                <td>{tipoTxt[v.tipo]}</td><td>{v.marca} {v.modelo}</td>
                <td>{v.km_actual.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[v.estado]}>{v.estado.replace(/_/g, " ")}</Insignia></td>
              </tr>
            ))}
            {vehiculos.length === 0 && <tr><td colSpan={5} className="py-6 text-center opacity-60">Todavía no hay vehículos cargados.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
