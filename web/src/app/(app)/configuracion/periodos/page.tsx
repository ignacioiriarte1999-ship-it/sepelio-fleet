import { Aviso, Boton, Campo, Insignia, Titulo } from "@/components/ui";
import { hoyAR } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { cerrarPeriodo, reabrirPeriodo } from "@/modules/configuracion/periodos";

export const dynamic = "force-dynamic";

function ultimosMeses(n: number): string[] {
  const [a, m] = hoyAR().split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    return d.toISOString().slice(0, 10);
  });
}

export default async function PeriodosPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await exigirRol("admin");
  const q = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("periodos_contables").select("periodo,estado,motivo");
  const estado = new Map((data ?? []).map((r: { periodo: string; estado: string }) => [r.periodo, r.estado]));
  return (
    <>
      <Titulo>Períodos contables</Titulo>
      <p className="mb-3 text-sm opacity-70">Un período cerrado no admite nuevas cargas de combustible, gastos ni órdenes de mantenimiento con fecha en ese mes. Reabrirlo exige un motivo y queda auditado.</p>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <ul className="space-y-2">
        {ultimosMeses(12).map((p) => {
          const cerrado = estado.get(p) === "cerrado";
          return (
            <li key={p} className="flex flex-wrap items-center gap-3 rounded border border-black/10 px-3 py-2 text-sm dark:border-white/15">
              <strong className="w-20">{p.slice(0, 7)}</strong>
              <Insignia tono={cerrado ? "mal" : "ok"}>{cerrado ? "cerrado" : "abierto"}</Insignia>
              {cerrado
                ? <form action={reabrirPeriodo.bind(null, p)} className="ml-auto flex items-end gap-2"><Campo label="" nombre="motivo" /><Boton>Reabrir</Boton></form>
                : <form action={cerrarPeriodo.bind(null, p)} className="ml-auto"><Boton peligro>Cerrar</Boton></form>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
