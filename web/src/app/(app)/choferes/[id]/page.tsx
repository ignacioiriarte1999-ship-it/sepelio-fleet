import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, VE_DATOS_PERSONALES, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { actualizarChofer, anularChofer, guardarDatosPersonales, vincularUsuario } from "@/modules/choferes/actions";
import { FormChofer } from "@/modules/choferes/components/FormChofer";
import { obtenerChofer, obtenerDatosPersonales } from "@/modules/choferes/queries";
import { SeccionDocumentos } from "@/modules/documentos/components/SeccionDocumentos";
import { listarDocumentos } from "@/modules/documentos/queries";

export const dynamic = "force-dynamic";

export default async function ChoferPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const c = await obtenerChofer(id);
  if (!c || c.anulado_at) notFound();

  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  const esAdmin = perfil.rol === "admin";
  const veSensibles = puede(perfil.rol, VE_DATOS_PERSONALES);
  const dp = veSensibles ? await obtenerDatosPersonales(id) : null;
  const documentos = veSensibles ? await listarDocumentos("chofer", id) : [];

  // Usuarios con rol chofer para vincular (solo admin; RLS ya limita perfiles a admin/gerente).
  let usuarios: { id: string; email: string }[] = [];
  if (esAdmin) {
    const supabase = await createClient();
    const { data } = await supabase.from("perfiles").select("id,email").eq("rol", "chofer").eq("activo", true).is("anulado_at", null).order("email");
    // Solo usuarios que todavía no tienen ficha (la propia ficha queda seleccionable). Un usuario no puede estar en dos fichas.
    const { data: ocupados } = await supabase.from("choferes").select("perfil_id").not("perfil_id", "is", null).neq("id", id).is("anulado_at", null);
    const enUso = new Set((ocupados ?? []).map((o) => (o as { perfil_id: string }).perfil_id));
    usuarios = ((data ?? []) as { id: string; email: string }[]).filter((u) => !enUso.has(u.id));
  }

  return (
    <div className="space-y-8">
      <div><Link href="/choferes" className="text-sm underline">← Choferes</Link><Titulo>{c.apellido}, {c.nombre}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      {escribe ? <FormChofer accion={actualizarChofer.bind(null, id)} c={c} /> : <p className="text-sm opacity-70">Solo lectura para tu rol.</p>}

      {veSensibles && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Datos personales <span className="text-xs font-normal opacity-60">(confidencial)</span></h2>
          {esAdmin ? (
            <form action={guardarDatosPersonales.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
              <Campo label="DNI" nombre="dni" defecto={dp?.dni} />
              <Campo label="CUIL" nombre="cuil" defecto={dp?.cuil} />
              <Campo label="Domicilio" nombre="domicilio" defecto={dp?.domicilio} />
              <Campo label="Teléfono" nombre="telefono" defecto={dp?.telefono} />
              <Campo label="Fecha de nacimiento" nombre="fecha_nacimiento" tipo="date" defecto={dp?.fecha_nacimiento} />
              <div className="sm:col-span-2"><Boton>Guardar datos personales</Boton></div>
            </form>
          ) : (
            <dl className="text-sm"><dt className="inline font-medium">DNI: </dt><dd className="inline">{dp?.dni ?? "—"}</dd></dl>
          )}
        </section>
      )}

      {esAdmin && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Usuario de acceso</h2>
          <form action={vincularUsuario.bind(null, id)} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm"><span>Usuario con rol chofer</span>
              <select name="perfil_id" defaultValue={c.perfil_id ?? ""} className="rounded border border-black/20 bg-transparent px-3 py-2 text-sm dark:border-white/25">
                <option value="">— sin usuario —</option>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}
              </select></label>
            <Boton>Vincular</Boton>
          </form>
        </section>
      )}

      {veSensibles && <SeccionDocumentos entidad="chofer" entidadId={id} documentos={documentos} puedeEscribir={esAdmin} />}

      {escribe && (
        <form action={anularChofer.bind(null, id)} className="flex flex-wrap items-end gap-3 border-t border-black/10 pt-6 dark:border-white/15">
          <Campo label="Anular ficha (motivo)" nombre="motivo" requerido /><Boton peligro>Anular</Boton>
        </form>
      )}
    </div>
  );
}
