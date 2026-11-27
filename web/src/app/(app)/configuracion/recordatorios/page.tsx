import { Aviso, Boton, Campo, Titulo } from "@/components/ui";
import { exigirRol } from "@/lib/sesion";
import { actualizarRegla } from "@/modules/notificaciones/actions";
import { listarReglas, whatsappHabilitado } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";
const ROLES = ["admin", "gerente", "operador", "chofer", "consulta"];
const BASE = { fecha: "por fecha", km: "por kilometraje", ambos: "por fecha y kilometraje" } as const;

export default async function ReglasPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await exigirRol("admin");
  const q = await searchParams;
  const [reglas, waEncendido] = await Promise.all([listarReglas(), whatsappHabilitado()]);
  return (
    <>
      <Titulo>Reglas de recordatorio</Titulo>
      <p className="mb-3 text-sm opacity-70">Cada aviso se genera una sola vez por hito. Las anticipaciones son los días previos al vencimiento en que se avisa (0 = el día del vencimiento); si el sistema no corrió unos días, solo se avisa el hito más urgente. Los documentos de personas nunca se notifican a operador ni consulta, y el rol «chofer» solo recibe lo propio.</p>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="space-y-4">
        {reglas.map((r) => (
          <form key={r.id} action={actualizarRegla.bind(null, r.id)} className="grid gap-3 rounded border border-black/10 p-3 text-sm sm:grid-cols-2 dark:border-white/15">
            <div className="sm:col-span-2"><strong>{r.nombre}</strong> <span className="opacity-60">({BASE[r.base]})</span></div>
            <Campo label="Anticipaciones (días, separados por coma)" nombre="anticipaciones" defecto={[...r.anticipaciones_dias].sort((a, b) => b - a).join(", ")} requerido />
            {r.base !== "fecha" && <Campo label="Anticipación en km" nombre="anticipacion_km" tipo="number" modo="numeric" paso="1" defecto={r.anticipacion_km} requerido />}
            <fieldset className="sm:col-span-2"><legend className="mb-1">Destinatarios</legend>
              <div className="flex flex-wrap gap-4">{ROLES.map((x) => <label key={x} className="flex items-center gap-1"><input type="checkbox" name="roles" value={x} defaultChecked={r.roles_destino.includes(x)} /> {x}</label>)}</div></fieldset>
            <label className="flex items-center gap-2"><input type="checkbox" name="email" defaultChecked={r.canales.includes("email")} /> Enviar también por correo</label>
            {waEncendido && <label className="flex items-center gap-2"><input type="checkbox" name="whatsapp" defaultChecked={r.canales.includes("whatsapp")} /> Enviar por WhatsApp (solo a quienes aceptaron)</label>}
            <label className="flex items-center gap-2"><input type="checkbox" name="activa" defaultChecked={r.activa} /> Regla activa</label>
            <div className="sm:col-span-2"><Boton>Guardar regla</Boton></div>
          </form>
        ))}
      </div>
    </>
  );
}
