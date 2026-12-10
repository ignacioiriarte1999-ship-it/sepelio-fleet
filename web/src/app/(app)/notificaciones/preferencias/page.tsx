import Link from "next/link";
import { Aviso, Boton, Campo, Titulo } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { pushEnv } from "@/lib/env";
import { activarWhatsapp, desactivarWhatsapp, guardarPreferencias } from "@/modules/notificaciones/actions";
import { ActivarPush } from "@/modules/notificaciones/components/ActivarPush";
import { emailHabilitado, estadoWhatsApp, whatsappHabilitado } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";
const enmascarar = (t: string) => `${t.slice(0, 3)}${"•".repeat(Math.max(t.length - 7, 3))}${t.slice(-4)}`;

export default async function PreferenciasPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer", "consulta");
  const q = await searchParams;
  const [email, wa, waEncendido] = await Promise.all([emailHabilitado(perfil.id), estadoWhatsApp(perfil.id), whatsappHabilitado()]);
  // Con el canal apagado la sección no se ofrece, salvo que alguien conserve un consentimiento y quiera darse de baja.
  const mostrarWa = waEncendido || wa.activo;
  return (
    <div className="max-w-md space-y-8">
      <div><Link href="/notificaciones" className="text-sm underline">← Notificaciones</Link><Titulo>Preferencias de aviso</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />

      <ActivarPush clavePublica={pushEnv()?.publicKey ?? null} />

      <form action={guardarPreferencias} className="space-y-3 text-sm">
        <h2 className="text-base font-semibold">Correo</h2>
        <p>Los avisos dentro de la aplicación siempre están activos.</p>
        <label className="flex items-center gap-2"><input type="checkbox" name="email" defaultChecked={email} className="size-4" /> Recibir también por correo ({perfil.email})</label>
        <Boton>Guardar</Boton>
      </form>

      {mostrarWa && <section className="space-y-3 text-sm">
        <h2 className="text-base font-semibold">WhatsApp</h2>
        {!waEncendido && <p className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2">El canal de WhatsApp está desactivado: no se te enviarán mensajes. Podés darte de baja de todos modos.</p>}
        {wa.activo ? (
          <>
            <p>Activo en <strong>{wa.telefono ? enmascarar(wa.telefono) : "—"}</strong>{wa.consentimiento_at && <> (consentimiento del {formatoFechaHora(wa.consentimiento_at)})</>}.</p>
            <form action={desactivarWhatsapp}><Boton peligro>Dejar de recibir por WhatsApp</Boton></form>
          </>
        ) : (
          <form action={activarWhatsapp} className="space-y-3">
            <Campo label="Tu celular" nombre="telefono" tipo="tel" defecto={wa.telefono} requerido ayuda="Formato internacional. Ej.: +54 9 11 5555 0000" />
            <label className="flex items-start gap-2"><input type="checkbox" name="acepto" className="mt-0.5 size-4" />
              <span>Acepto recibir avisos de SEPELIO FLEET (vencimientos y mantenimientos) por WhatsApp en este número. Los mensajes no incluyen datos personales; el detalle se ve dentro de la aplicación. Puedo darme de baja en cualquier momento desde esta pantalla o respondiendo BAJA.</span></label>
            <Boton>Activar WhatsApp</Boton>
          </form>
        )}
      </section>}
    </div>
  );
}
