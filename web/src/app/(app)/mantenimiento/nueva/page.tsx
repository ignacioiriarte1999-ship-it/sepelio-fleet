import { OrdenForm } from "@/components/OrdenForm";
import { Aviso, FaltanDatos, Titulo } from "@/components/ui";
import { hoyAR } from "@/lib/fechas";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarProveedores } from "@/modules/proveedores/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevaOrden({ searchParams }: { searchParams: Promise<{ error?: string; vehiculo?: string; plan?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado !== "baja");
  const proveedores = (await listarProveedores()).filter((p) => p.activo && p.tipo === "taller");
  const vehiculoInicial = vehiculos.some((v) => v.id === q.vehiculo) ? q.vehiculo : undefined;
  return (
    <div className="max-w-xl">
      <Titulo>Nueva orden de mantenimiento</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      {vehiculos.length === 0 ? (
        <FaltanDatos titulo="Todavía no hay vehículos cargados" enlaces={[{ href: "/vehiculos/nuevo", texto: "Cargar un vehículo" }]}>
          Para abrir una orden de mantenimiento primero tiene que existir el vehículo en el sistema.
        </FaltanDatos>
      ) : (
        <OrdenForm
          hoy={hoyAR()}
          vehiculos={vehiculos.map((v) => [v.id, `${v.patente} · ${v.marca} ${v.modelo}`])}
          proveedores={proveedores.map((p) => [p.id, p.razon_social])}
          vehiculoInicial={vehiculoInicial}
          planInicial={vehiculoInicial ? q.plan : undefined}
        />
      )}
    </div>
  );
}
