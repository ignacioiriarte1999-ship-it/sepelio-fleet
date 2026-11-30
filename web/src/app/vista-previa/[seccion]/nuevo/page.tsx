import Link from "next/link";
import { notFound } from "next/navigation";
import { PrevistaShell } from "@/components/previa/PrevistaShell";
import { Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { exigirDesarrollo, rolDe } from "@/lib/vista-previa";
import { FORMULARIOS, SECCIONES } from "@/lib/vista-previa-secciones";

export const dynamic = "force-dynamic";

export default async function PreviaFormularioSeccion({ params, searchParams }: { params: Promise<{ seccion: string }>; searchParams: Promise<{ rol?: string }> }) {
  exigirDesarrollo();
  const { seccion } = await params;
  const f = FORMULARIOS[seccion];
  if (!f) notFound();
  const rol = rolDe((await searchParams).rol);
  return (
    <PrevistaShell rol={rol} ruta={`/vista-previa/${seccion}/nuevo`}>
      <div className="max-w-2xl space-y-6">
        <div><Link href={`/vista-previa/${seccion}`} className="text-sm">← {SECCIONES[seccion]?.titulo ?? "Volver"}</Link><Titulo>{f.titulo}</Titulo></div>
        <form className="grid gap-4 sm:grid-cols-2">
          {f.campos.map((c) => (
            <div key={c.nombre} className={c.ancho ? "sm:col-span-2" : ""}>
              {c.tipo === "select" ? <Seleccion label={c.label} nombre={c.nombre} opciones={(c.opciones ?? []).map((o): [string, string] => [o, o])} />
                : c.tipo === "textarea" ? (
                  <label className="flex flex-col gap-1 text-sm"><span className="font-medium">{c.label}{c.requerido && <span aria-hidden className="text-[var(--peligro)]"> *</span>}</span>
                    <textarea name={c.nombre} required={c.requerido} rows={4} className="w-full" /></label>)
                : <Campo label={c.label} nombre={c.nombre} tipo={c.tipo} requerido={c.requerido} ayuda={c.ayuda} />}
            </div>
          ))}
          <div className="sm:col-span-2"><Boton>{f.guardar}</Boton></div>
        </form>
        {f.nota && <p className="text-xs text-[var(--tinta-2)]">{f.nota}</p>}
      </div>
    </PrevistaShell>
  );
}
