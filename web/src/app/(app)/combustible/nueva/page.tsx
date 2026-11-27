import { Titulo } from "@/components/ui";
import { CargaForm } from "@/components/CargaForm";
import { ahoraLocalAR } from "@/lib/fechas";
import { CARGA_COMBUSTIBLE } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarChoferes } from "@/modules/choferes/queries";
import { MEDIOS_PAGO } from "@/modules/combustible/schemas";
import { listarProveedores } from "@/modules/proveedores/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevaCarga() {
  const perfil = await exigirRol(...CARGA_COMBUSTIBLE);
  const esChofer = perfil.rol === "chofer";
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado !== "baja");
  const choferes = esChofer ? [] : (await listarChoferes()).filter((c) => c.estado === "activo");
  const proveedores = esChofer ? [] : (await listarProveedores()).filter((p) => p.activo && p.tipo === "estacion");
  return (
    <div className="mx-auto max-w-lg">
      <Titulo>Registrar carga</Titulo>
      {esChofer && vehiculos.length === 0 && <p className="mb-3 text-sm">No tenés un vehículo en curso asignado. Pedí a un operador que inicie tu asignación.</p>}
      <CargaForm usuarioId={perfil.id} esChofer={esChofer} fechaInicial={ahoraLocalAR()} medios={MEDIOS_PAGO}
        vehiculos={vehiculos.map((v): [string, string] => [v.id, `${v.patente} · ${v.marca} ${v.modelo} (${v.km_actual.toLocaleString("es-AR")} km)`])}
        choferes={choferes.map((c): [string, string] => [c.id, `${c.apellido}, ${c.nombre}`])}
        proveedores={proveedores.map((p): [string, string] => [p.id, p.razon_social])} />
    </div>
  );
}
