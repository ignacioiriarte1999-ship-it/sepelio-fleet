import Link from "next/link";
import { Filtros } from "@/components/Filtros";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { filtrarVehiculos, texto } from "@/lib/filtros";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarVehiculos } from "@/modules/vehiculos/queries";
import { TIPOS_VEHICULO } from "@/modules/vehiculos/schemas";

export const dynamic = "force-dynamic";
const tipoTxt = Object.fromEntries(TIPOS_VEHICULO);
const ESTADOS: [string, string][] = [["activo", "Activo"], ["en_taller", "En taller"], ["fuera_de_servicio", "Fuera de servicio"], ["baja", "Baja"]];
const tono = { activo: "ok", en_taller: "aviso", fuera_de_servicio: "aviso", baja: "mal" } as const;

export default async function VehiculosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; estado?: string; tipo?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const q = await searchParams;
  const todos = await listarVehiculos();
  const [fq, festado, ftipo] = [texto(q.q), texto(q.estado), texto(q.tipo)];
  const vehiculos = filtrarVehiculos(todos, { q: fq, estado: festado, tipo: ftipo });
  return (
    <>
      <Titulo accion={puede(perfil.rol, ESCRITURA_FLOTA) ? <Link href="/vehiculos/nuevo" className={enlacePrincipal}>Nuevo vehículo</Link> : null}>Vehículos</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <Filtros ruta="/vehiculos" q={fq} buscar="Buscar por patente, marca o modelo" total={todos.length} cargadas={todos.length} mostrados={vehiculos.length}
        selectores={[
          { nombre: "estado", label: "Estado", valor: festado, opciones: ESTADOS },
          { nombre: "tipo", label: "Tipo", valor: ftipo, opciones: TIPOS_VEHICULO },
        ]} />
      <div className="overflow-x-auto">
        <table className="tarjetas w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Patente</th><th>Tipo</th><th>Unidad</th><th>Km</th><th>Estado</th></tr></thead>
          <tbody>
            {vehiculos.map((v) => (
              <tr key={v.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium"><Link href={`/vehiculos/${v.id}`} className="underline">{v.patente}</Link></td>
                <td data-label="Tipo">{tipoTxt[v.tipo]}</td><td data-label="Unidad">{v.marca} {v.modelo}</td>
                <td data-label="Km">{v.km_actual.toLocaleString("es-AR")}</td>
                <td><Insignia tono={tono[v.estado]}>{v.estado.replace(/_/g, " ")}</Insignia></td>
              </tr>
            ))}
            {vehiculos.length === 0 && <tr><td colSpan={5} className="py-6 text-center opacity-60">{todos.length === 0 ? "Todavía no hay vehículos cargados." : "Ningún vehículo coincide con el filtro."}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
