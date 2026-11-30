import { notFound } from "next/navigation";
import { PrevistaShell } from "@/components/previa/PrevistaShell";
import Link from "next/link";
import { Insignia, Titulo, enlacePrincipal } from "@/components/ui";
import { exigirDesarrollo, rolDe } from "@/lib/vista-previa";
import { FORMULARIOS, SECCIONES } from "@/lib/vista-previa-secciones";

export const dynamic = "force-dynamic";

export default async function PreviaSeccion({ params, searchParams }: { params: Promise<{ seccion: string }>; searchParams: Promise<{ rol?: string }> }) {
  exigirDesarrollo();
  const { seccion } = await params;
  const s = SECCIONES[seccion];
  if (!s) notFound();
  const rol = rolDe((await searchParams).rol);
  return (
    <PrevistaShell rol={rol} ruta={`/vista-previa/${seccion}`}>
      <Titulo accion={FORMULARIOS[seccion] ? <Link href={`/vista-previa/${seccion}/nuevo`} className={enlacePrincipal}>{FORMULARIOS[seccion].boton}</Link> : null}>{s.titulo}</Titulo>
      <p className="mb-5 text-sm text-[var(--tinta-2)]">{s.nota} Datos de muestra.</p>
      <div className="overflow-x-auto">
        <table>
          <thead><tr>{s.columnas.map((c, i) => <th key={c} className={s.derecha?.includes(i) ? "text-right" : ""}>{c}</th>)}</tr></thead>
          <tbody>
            {s.filas.map((f, r) => (
              <tr key={r}>{f.map((c, i) => <td key={i} className={`${s.derecha?.includes(i) ? "text-right" : ""} ${i === 0 ? "font-medium" : ""}`}>{Array.isArray(c) ? <Insignia tono={c[1]}>{c[0]}</Insignia> : c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </PrevistaShell>
  );
}
