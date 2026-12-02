import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarProveedores } from "@/modules/proveedores/queries";
import { TIPOS_PROVEEDOR } from "@/modules/proveedores/schemas";

export const dynamic = "force-dynamic";
const tipoTxt = Object.fromEntries(TIPOS_PROVEEDOR);

export default async function ProveedoresPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const q = await searchParams;
  const lista = await listarProveedores();
  return (
    <>
      <Titulo accion={puede(perfil.rol, ESCRITURA_FLOTA) ? <Link href="/proveedores/nuevo" className={enlacePrincipal}>Nuevo proveedor</Link> : null}>Proveedores</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="oc-3 oc-4 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Razón social</th><th>Tipo</th><th>CUIT</th><th>Contacto</th><th>Estado</th></tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2"><Link href={`/proveedores/${p.id}`} className="underline">{p.razon_social}</Link></td>
                <td>{tipoTxt[p.tipo]}</td><td>{p.cuit ?? "—"}</td><td>{p.contacto ?? "—"}</td>
                <td><Insignia tono={p.activo ? "ok" : "neutro"}>{p.activo ? "activo" : "inactivo"}</Insignia></td>
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={5} className="py-6 text-center opacity-60">Todavía no hay proveedores.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
