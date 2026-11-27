import { Aviso, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearProveedor } from "@/modules/proveedores/actions";
import { FormProveedor } from "@/modules/proveedores/components/FormProveedor";

export const dynamic = "force-dynamic";

export default async function NuevoProveedor({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  return (<><Titulo>Nuevo proveedor</Titulo><div className="mb-3"><Aviso error={q.error} /></div><FormProveedor accion={crearProveedor} /></>);
}
