import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Seccion, Titulo } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { actualizarUsuario, restablecerClave } from "@/modules/usuarios/actions";
import { CampoClave, SelectorRol } from "@/modules/usuarios/components";
import { obtenerUsuario } from "@/modules/usuarios/queries";

export const dynamic = "force-dynamic";

export default async function UsuarioPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const yo = await exigirRol("admin");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const u = await obtenerUsuario(id);
  if (!u) notFound();
  const soyYo = u.id === yo.id;
  const nombre = [u.nombre, u.apellido].filter(Boolean).join(" ") || u.email;
  return (
    <div className="max-w-lg space-y-8">
      <div>
        <Link href="/configuracion/usuarios" className="text-sm underline">← Usuarios</Link>
        <Titulo>{nombre}</Titulo>
        <p className="-mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--tinta-2)]">
          <span className="break-all">{u.email}</span>
          {u.activo ? <Insignia tono="ok">activo</Insignia> : <Insignia tono="mal">desactivado</Insignia>}
          {u.debe_cambiar_clave && <Insignia tono="aviso">contraseña temporal</Insignia>}
        </p>
        <p className="mt-1 text-sm text-[var(--tinta-2)]">Último ingreso: {u.ultimo_ingreso ? formatoFechaHora(u.ultimo_ingreso) : "todavía no entró"}</p>
      </div>
      <Aviso ok={q.ok} error={q.error} />

      <Seccion titulo="Datos y permisos">
        <form action={actualizarUsuario.bind(null, id)} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Nombre" nombre="nombre" defecto={u.nombre} requerido />
            <Campo label="Apellido" nombre="apellido" defecto={u.apellido} requerido />
          </div>
          {soyYo ? (
            <>
              <input type="hidden" name="rol" value={u.rol} /><input type="hidden" name="activo" value="on" />
              <p className="text-sm text-[var(--tinta-2)]">Es tu cuenta: tu rol y tu estado los puede cambiar otro administrador.</p>
            </>
          ) : (
            <>
              <SelectorRol defecto={u.rol} />
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="activo" defaultChecked={u.activo} className="mt-0.5 size-4" />
                <span><span className="font-medium">Cuenta activa</span>
                  <span className="block text-xs text-[var(--tinta-2)]">Si la desactivás, no puede entrar a la aplicación. Su historial queda guardado y la podés reactivar cuando quieras.</span></span>
              </label>
            </>
          )}
          <Boton>Guardar cambios</Boton>
        </form>
      </Seccion>

      {u.rol === "chofer" && (
        <Seccion titulo="Ficha de chofer">
          <p className="text-sm">{u.chofer
            ? <>Vinculado a <Link href={`/choferes/${u.chofer.id}`} className="underline">{u.chofer.apellido}, {u.chofer.nombre}</Link>. El vínculo se cambia desde la ficha del chofer.</>
            : <>No está vinculado a ninguna ficha: no va a ver asignaciones. Vinculalo desde la <Link href="/choferes" className="underline">ficha del chofer</Link>.</>}</p>
        </Seccion>
      )}

      {!soyYo && (
        <Seccion titulo="Restablecer contraseña">
          <form action={restablecerClave.bind(null, id)} className="space-y-4">
            <p className="text-sm text-[var(--tinta-2)]">Para cuando se la olvida. La contraseña actual deja de funcionar y la persona tiene que cambiar la nueva al entrar.</p>
            <CampoClave label="Contraseña temporal nueva" nombre="clave" ayuda="Mínimo 10 caracteres, con letras y números." />
            <Boton peligro>Restablecer contraseña</Boton>
          </form>
        </Seccion>
      )}
    </div>
  );
}
