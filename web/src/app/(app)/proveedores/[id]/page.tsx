import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { actualizarProveedor, anularProveedor } from "@/modules/proveedores/actions";
import { FormProveedor } from "@/modules/proveedores/components/FormProveedor";
import { obtenerProveedor } from "@/modules/proveedores/queries";

export const dynamic = "force-dynamic";

export default async function ProveedorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const p = await obtenerProveedor(id);
  if (!p || p.anulado_at) notFound();
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  return (
    <div className="space-y-6">
      <div><Link href="/proveedores" className="text-sm underline">← Proveedores</Link><Titulo>{p.razon_social}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      {escribe ? <FormProveedor accion={actualizarProveedor.bind(null, id)} p={p} /> : <p className="text-sm opacity-70">Solo lectura para tu rol.</p>}
      {escribe && (
        <form action={anularProveedor.bind(null, id)} className="flex flex-wrap items-end gap-3 border-t border-black/10 pt-6 dark:border-white/15">
          <Campo label="Anular proveedor (motivo)" nombre="motivo" requerido /><Boton peligro>Anular</Boton>
        </form>
      )}
    </div>
  );
}
