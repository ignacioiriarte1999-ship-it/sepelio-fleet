import { Aviso, Titulo } from "@/components/ui";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { actualizarUsuario } from "@/modules/configuracion/actions";
import type { Perfil } from "@/types/database";

export const dynamic = "force-dynamic";
const ROLES = ["admin", "gerente", "operador", "chofer", "consulta"];

export default async function UsuariosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const yo = await exigirRol("admin");
  const q = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("perfiles").select("id,email,nombre,apellido,rol,activo").is("anulado_at", null).order("activo").order("email");
  const perfiles = (data ?? []) as Perfil[];
  return (
    <>
      <Titulo>Usuarios</Titulo>
      <p className="mb-3 text-sm opacity-70">Los usuarios nuevos se crean desde Supabase (invitación) y llegan acá inactivos y sin privilegios. Activalos y asignales un rol.</p>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <ul className="space-y-2">
        {perfiles.map((p) => (
          <li key={p.id} className="rounded border border-black/10 px-3 py-2 dark:border-white/15">
            <form action={actualizarUsuario.bind(null, p.id)} className="flex flex-wrap items-center gap-3 text-sm">
              <span className="min-w-52 flex-1">{p.email}{p.id === yo.id && " (vos)"}{!p.activo && <strong className="ml-2 text-amber-700 dark:text-amber-300">pendiente</strong>}</span>
              <select name="rol" defaultValue={p.rol} className="rounded border border-black/20 bg-transparent px-2 py-1 dark:border-white/25">
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <label className="flex items-center gap-1"><input type="checkbox" name="activo" defaultChecked={p.activo} /> activo</label>
              <button className="rounded bg-[var(--acento)] px-3 py-1 text-white">Guardar</button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
