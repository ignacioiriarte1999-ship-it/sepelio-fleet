import Link from "next/link";
import { Aviso, FaltanDatos, Titulo } from "@/components/ui";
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
  const asignadas = (await listarAsignaciones("en_curso")).filas;
  const enCurso = esChofer ? new Set(asignadas.map((a) => a.vehiculo_id)) : null;
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado !== "baja" && (!enCurso || enCurso.has(v.id)));
  // Ayudas del formulario: último km de cada vehículo y chofer de su asignación en curso (se propone, se puede cambiar).
  const kmActual = Object.fromEntries(vehiculos.map((v) => [v.id, v.km_actual]));
  const choferSugerido = Object.fromEntries(asignadas.map((a) => [a.vehiculo_id, a.chofer_id]));
  const combustibles = Object.fromEntries(vehiculos.map((v) => [v.id, v.combustibles ?? [v.combustible]]));
  const choferes = esChofer ? [] : (await listarChoferes()).filter((c) => c.estado === "activo");
  const proveedores = esChofer ? [] : (await listarProveedores()).filter((p) => p.activo && p.tipo === "estacion");
  return (
    <div className="mx-auto max-w-lg">
      <Titulo>Registrar carga</Titulo>
      {esChofer && vehiculos.length === 0 && <div className="mb-4 space-y-3">
        <Aviso error="No tenés una asignación en curso, y solo se puede cargar combustible en el vehículo de una asignación en curso. Pedí a un operador que inicie tu asignación." />
        <Link href="/" className="inline-block text-sm">← Volver al inicio</Link>
      </div>}
      {!esChofer && vehiculos.length === 0 && (
        <FaltanDatos titulo="Todavía no hay vehículos cargados" enlaces={[{ href: "/vehiculos/nuevo", texto: "Cargar un vehículo" }]}>
          Para registrar una carga de combustible primero tiene que existir el vehículo en el sistema.
        </FaltanDatos>
      )}
      <CargaForm usuarioId={perfil.id} esChofer={esChofer} fechaInicial={ahoraLocalAR()} medios={MEDIOS_PAGO}
        kmActual={kmActual} choferSugerido={choferSugerido} combustibles={combustibles}
        vehiculos={vehiculos.map((v): [string, string] => [v.id, `${v.patente} · ${v.marca} ${v.modelo}`])}
        choferes={choferes.map((c): [string, string] => [c.id, `${c.apellido}, ${c.nombre}`])}
        proveedores={proveedores.map((p): [string, string] => [p.id, p.razon_social])} />
    </div>
  );
}
