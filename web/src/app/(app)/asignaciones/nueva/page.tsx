import { Aviso, FaltanDatos, Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { ahoraLocalAR, formatoFechaHora } from "@/lib/fechas";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearAsignacion } from "@/modules/asignaciones/actions";
import { TIPOS_ASIGNACION } from "@/modules/asignaciones/schemas";
import { listarChoferes } from "@/modules/choferes/queries";
import { listarServiciosActivos } from "@/modules/servicios/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevaAsignacion({ searchParams }: { searchParams: Promise<{ error?: string; servicio?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado === "activo");
  const choferes = (await listarChoferes()).filter((c) => c.estado === "activo");
  const servicios = await listarServiciosActivos();
  return (
    <div className="max-w-xl">
      <Titulo>Nueva asignación</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      {vehiculos.length === 0 || choferes.length === 0 ? (
        <FaltanDatos titulo={vehiculos.length === 0 && choferes.length === 0 ? "Faltan vehículos y choferes" : vehiculos.length === 0 ? "No hay vehículos activos" : "No hay choferes activos"}
          enlaces={[...(vehiculos.length === 0 ? [{ href: "/vehiculos/nuevo", texto: "Cargar un vehículo" }] : []), ...(choferes.length === 0 ? [{ href: "/choferes/nuevo", texto: "Cargar un chofer" }] : [])]}>
          Una asignación une un vehículo activo con un chofer activo. Cuando estén cargados, volvé a esta pantalla.
        </FaltanDatos>
      ) : (
      <form action={crearAsignacion} className="grid gap-4 sm:grid-cols-2">
        <Seleccion label="Vehículo (solo activos)" nombre="vehiculo_id" opciones={vehiculos.map((v) => [v.id, `${v.patente} · ${v.marca} ${v.modelo}`])} />
        <Seleccion label="Chofer (solo activos)" nombre="chofer_id" opciones={choferes.map((c) => [c.id, `${c.apellido}, ${c.nombre}`])} />
        <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_ASIGNACION} />
        <Seleccion label="Servicio fúnebre (opcional)" nombre="servicio_id" defecto={servicios.some((s) => s.id === q.servicio) ? q.servicio : ""}
          opciones={[["", "— sin servicio —"], ...servicios.map((s): [string, string] => [s.id, `${s.numero} · ${formatoFechaHora(s.inicio)}`])]} />
        <Campo label="Inicio" nombre="inicio" tipo="datetime-local" defecto={ahoraLocalAR()} requerido />
        <Campo label="Fin previsto" nombre="fin" tipo="datetime-local" ayuda="Vacío = sin fin definido (ocupa la unidad hasta cerrarla)" />
        <div className="sm:col-span-2"><Campo label="Observaciones" nombre="observaciones" /></div>
        <p className="text-xs opacity-60 sm:col-span-2">El sistema rechaza solapamientos, vehículos no disponibles, choferes inactivos o con licencia vencida.</p>
        <div className="sm:col-span-2"><Boton>Crear asignación</Boton></div>
      </form>
      )}
    </div>
  );
}
