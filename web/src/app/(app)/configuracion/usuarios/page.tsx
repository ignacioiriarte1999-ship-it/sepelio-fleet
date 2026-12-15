import Link from "next/link";
import { Filtros } from "@/components/Filtros";
import { Aviso, Insignia, Titulo, enlacePrincipal } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { coincide, texto } from "@/lib/filtros";
import { exigirRol } from "@/lib/sesion";
import { listarUsuarios } from "@/modules/usuarios/queries";
import { ROLES, nombreRol } from "@/modules/usuarios/schemas";

export const dynamic = "force-dynamic";

export default async function UsuariosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; rol?: string; estado?: string }> }) {
  const yo = await exigirRol("admin");
  const q = await searchParams;
  const todos = await listarUsuarios();
  const [fq, frol, festado] = [texto(q.q), texto(q.rol), texto(q.estado)];
  const usuarios = todos.filter((u) =>
    (!frol || u.rol === frol) && (!festado || (festado === "activo") === u.activo) && coincide([u.email, u.nombre, u.apellido], fq));
  return (
    <>
      <Titulo accion={<Link href="/configuracion/usuarios/nuevo" className={enlacePrincipal}>Nuevo usuario</Link>}>Usuarios</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <Filtros ruta="/configuracion/usuarios" q={fq} buscar="Buscar por nombre o correo" total={todos.length} cargadas={todos.length} mostrados={usuarios.length}
        selectores={[
          { nombre: "rol", label: "Rol", valor: frol, opciones: ROLES.map(([v, n]) => [v, n]) },
          { nombre: "estado", label: "Estado", valor: festado, opciones: [["activo", "Activos"], ["inactivo", "Desactivados"]] },
        ]} />
      <div className="overflow-x-auto">
        <table className="tarjetas w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Nombre</th><th>Correo</th><th>Rol</th><th>Último ingreso</th><th>Estado</th></tr></thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                <td className="py-2 font-medium">
                  <Link href={`/configuracion/usuarios/${u.id}`} className="underline">{u.apellido || u.nombre ? `${u.apellido ?? ""}, ${u.nombre ?? ""}`.replace(/^, |, $/g, "") : "Sin nombre"}</Link>
                  {u.id === yo.id && <span className="ml-1 text-xs font-normal text-[var(--tinta-2)]">(vos)</span>}
                </td>
                <td data-label="Correo" className="break-all">{u.email}</td>
                <td data-label="Rol">{nombreRol(u.rol)}</td>
                <td data-label="Último ingreso">{u.ultimo_ingreso ? formatoFechaHora(u.ultimo_ingreso) : "Nunca"}</td>
                <td>
                  <span className="inline-flex flex-wrap gap-1.5">
                    {u.activo ? <Insignia tono="ok">activo</Insignia> : <Insignia tono="mal">desactivado</Insignia>}
                    {u.activo && u.debe_cambiar_clave && <Insignia tono="aviso">contraseña temporal</Insignia>}
                  </span>
                </td>
              </tr>
            ))}
            {usuarios.length === 0 && <tr><td colSpan={5} className="py-6 text-center opacity-60">Ningún usuario coincide con el filtro.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
