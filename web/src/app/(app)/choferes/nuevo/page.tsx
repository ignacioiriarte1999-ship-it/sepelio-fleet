import { Aviso, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearChofer } from "@/modules/choferes/actions";
import { FormChofer } from "@/modules/choferes/components/FormChofer";

export const dynamic = "force-dynamic";

export default async function NuevoChofer({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  return (<><Titulo>Nuevo chofer</Titulo><div className="mb-3"><Aviso error={q.error} /></div><FormChofer accion={crearChofer} /></>);
}
