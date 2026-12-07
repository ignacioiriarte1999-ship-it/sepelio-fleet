import { Aviso, FaltanDatos, Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { hoyAR } from "@/lib/fechas";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearOrden } from "@/modules/mantenimiento/actions";
import { listarPlanes } from "@/modules/mantenimiento/queries";
import { listarProveedores } from "@/modules/proveedores/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevaOrden({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado !== "baja");
  const proveedores = (await listarProveedores()).filter((p) => p.activo && p.tipo === "taller");
  const planes = await listarPlanes();
  return (
    <div className="max-w-xl">
      <Titulo>Nueva orden de mantenimiento</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      {vehiculos.length === 0 ? (
        <FaltanDatos titulo="Todavía no hay vehículos cargados" enlaces={[{ href: "/vehiculos/nuevo", texto: "Cargar un vehículo" }]}>
          Para abrir una orden de mantenimiento primero tiene que existir el vehículo en el sistema.
        </FaltanDatos>
      ) : (
      <form action={crearOrden} className="grid gap-4 sm:grid-cols-2">
        <Seleccion label="Vehículo" nombre="vehiculo_id" opciones={vehiculos.map((v) => [v.id, `${v.patente} · ${v.marca} ${v.modelo} (${v.km_actual.toLocaleString("es-AR")} km)`])} />
        <Seleccion label="Tipo" nombre="tipo" opciones={[["preventivo", "Preventivo"], ["correctivo", "Correctivo"]]} />
        <Campo label="Fecha de ingreso" nombre="fecha_ingreso" tipo="date" defecto={hoyAR()} requerido />
        <Campo label="Km al ingreso" nombre="km" tipo="number" modo="numeric" paso="1" ayuda="Opcional. Si lo cargás, valida contra el odómetro" />
        <div className="sm:col-span-2"><Campo label="Descripción del trabajo" nombre="descripcion" requerido /></div>
        <Seleccion label="Taller" nombre="proveedor_id" opciones={[["", "—"], ...proveedores.map((p): [string, string] => [p.id, p.razon_social])]} />
        <Seleccion label="Plan que cumple" nombre="plan_id" opciones={[["", "—"], ...planes.map((p): [string, string] => [p.id, `${p.tarea}${p.vehiculos ? ` (${p.vehiculos.patente})` : ""}`])]} />
        <Campo label="Mano de obra ($)" nombre="costo_mano_obra" tipo="number" modo="decimal" paso="0.01" />
        <Campo label="Repuestos ($)" nombre="costo_repuestos" tipo="number" modo="decimal" paso="0.01" />
        <p className="text-xs opacity-60 sm:col-span-2">Al abrir la orden el vehículo pasa a «en taller» y no puede asignarse. Los costos finales se confirman al cerrarla.</p>
        <div className="sm:col-span-2"><Boton>Abrir orden</Boton></div>
      </form>
      )}
    </div>
  );
}
