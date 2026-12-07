import Link from "next/link";
import { Aviso, Boton, Campo, Titulo } from "@/components/ui";
import { exigirRol } from "@/lib/sesion";
import { crearUsuario } from "@/modules/usuarios/actions";
import { CampoClave, SelectorRol } from "@/modules/usuarios/components";
import { choferesSinUsuario } from "@/modules/usuarios/queries";

export const dynamic = "force-dynamic";

export default async function NuevoUsuario({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await exigirRol("admin");
  const q = await searchParams;
  const choferes = await choferesSinUsuario();
  return (
    <div className="max-w-lg">
      <Link href="/configuracion/usuarios" className="text-sm underline">← Usuarios</Link>
      <Titulo>Nuevo usuario</Titulo>
      <div className="mb-4"><Aviso error={q.error} /></div>
      <form action={crearUsuario} className="space-y-5">
        <Campo label="Correo" nombre="email" tipo="email" requerido ayuda="Con este correo va a iniciar sesión." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Nombre" nombre="nombre" requerido />
          <Campo label="Apellido" nombre="apellido" requerido />
        </div>
        <SelectorRol />
        {choferes.length > 0 && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Ficha de chofer</span>
            <select name="chofer_id" defaultValue="" className="w-full">
              <option value="">Ninguna</option>
              {choferes.map((c) => <option key={c.id} value={c.id}>{c.apellido}, {c.nombre}</option>)}
            </select>
            <span className="text-xs text-[var(--tinta-2)]">Solo si el rol es Chofer: así ve sus asignaciones y recibe sus avisos.</span>
          </label>
        )}
        <CampoClave label="Contraseña temporal" nombre="clave"
          ayuda="Mínimo 10 caracteres, con letras y números. Pasásela a la persona por un medio privado: la va a tener que cambiar la primera vez que entre." />
        <Boton>Crear usuario</Boton>
      </form>
    </div>
  );
}
