import { Aviso, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearVehiculo } from "@/modules/vehiculos/actions";
import { FormVehiculo } from "@/modules/vehiculos/components/FormVehiculo";

export const dynamic = "force-dynamic";

export default async function NuevoVehiculo({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  return (
    <>
      <Titulo>Nuevo vehículo</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      <FormVehiculo accion={crearVehiculo} />
    </>
  );
}
