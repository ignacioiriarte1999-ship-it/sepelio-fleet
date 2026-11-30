import Link from "next/link";
import { Aviso, Titulo } from "@/components/ui";
import { CargaForm } from "@/components/CargaForm";
import { ahoraLocalAR } from "@/lib/fechas";
import { CARGA_COMBUSTIBLE } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarAsignaciones } from "@/modules/asignaciones/queries";
import { listarChoferes } from "@/modules/choferes/queries";
import { MEDIOS_PAGO } from "@/modules/combustible/schemas";
import { listarProveedores } from "@/modules/proveedores/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevaCarga() {
  const perfil = await exigirRol(...CARGA_COMBUSTIBLE);
  const esChofer = perfil.rol === "chofer";
  // El chofer solo puede cargar en el vehículo de una asignación EN CURSO (lo exige la base): no se le ofrece otro.
  const enCurso = esChofer ? new Set((await listarAsignaciones("en_curso")).map((a) => a.vehiculo_id)) : null;
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado !== "baja" && (!enCurso || enCurso.has(v.id)));
  const choferes = esChofer ? [] : (await listarChoferes()).filter((c) => c.estado === "activo");
  const proveedores = esChofer ? [] : (await listarProveedores()).filter((p) => p.activo && p.tipo === "estacion");
  return (
    <div className="mx-auto max-w-lg">
      <Titulo>Registrar carga</Titulo>
      {esChofer && vehiculos.length === 0 && <div className="mb-4 space-y-3">
        <Aviso error="No tenés una asignación en curso, y solo se puede cargar combustible en el vehículo de una asignación en curso. Pedí a un operador que inicie tu asignación." />
        <Link href="/" className="inline-block text-sm">← Volver al inicio</Link>
      </div>}
      <CargaForm usuarioId={perfil.id} esChofer={esChofer} fechaInicial={ahoraLocalAR()} medios={MEDIOS_PAGO}
        vehiculos={vehiculos.map((v): [string, string] => [v.id, `${v.patente} · ${v.marca} ${v.modelo} (${v.km_actual.toLocaleString("es-AR")} km)`])}
        choferes={choferes.map((c): [string, string] => [c.id, `${c.apellido}, ${c.nombre}`])}
        proveedores={proveedores.map((p): [string, string] => [p.id, p.razon_social])} />
    </div>
  );
}
