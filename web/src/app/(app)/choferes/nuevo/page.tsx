import { Aviso, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearChofer } from "@/modules/choferes/actions";
import { FormChofer } from "@/modules/choferes/components/FormChofer";
import { usuariosSinFicha } from "@/modules/choferes/queries";

export const dynamic = "force-dynamic";

export default async function NuevoChofer({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const perfil = await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  // Vincular con un usuario es tarea de admin (la base lo exige), así que solo a él se le ofrece la precarga.
  const usuarios = perfil.rol === "admin" ? await usuariosSinFicha() : undefined;
  return (<><Titulo>Nuevo chofer</Titulo><div className="mb-3"><Aviso error={q.error} /></div><FormChofer accion={crearChofer} usuarios={usuarios} /></>);
}
