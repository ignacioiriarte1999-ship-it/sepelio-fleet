import { Boton, Campo, Insignia, Seleccion } from "@/components/ui";
import { estadoVencimiento, formatoFecha, hoyAR } from "@/lib/fechas";
import type { Documento } from "@/types/database";
import { anularDocumento, subirDocumento } from "../actions";
import { TIPOS_DOC_CHOFER, TIPOS_DOC_VEHICULO } from "../schemas";

const tono = { vencido: "mal", por_vencer: "aviso", vigente: "ok", sin_fecha: "neutro" } as const;
const texto = { vencido: "vencido", por_vencer: "por vencer", vigente: "vigente", sin_fecha: "sin vencimiento" } as const;

export function SeccionDocumentos({ entidad, entidadId, documentos, puedeEscribir }: {
  entidad: "vehiculo" | "chofer"; entidadId: string; documentos: Documento[]; puedeEscribir: boolean;
}) {
  const tipos = entidad === "vehiculo" ? TIPOS_DOC_VEHICULO : TIPOS_DOC_CHOFER;
  const nombreTipo = Object.fromEntries([...TIPOS_DOC_VEHICULO, ...TIPOS_DOC_CHOFER]);
  const hoy = hoyAR();
  const vigentes = documentos.filter((d) => d.vigente);
  const historial = documentos.filter((d) => !d.vigente);

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Documentación</h2>
      <ul className="space-y-2 text-sm">
        {vigentes.map((d) => {
          const est = estadoVencimiento(d.vencimiento, hoy);
          return (
            <li key={d.id} className="flex flex-wrap items-center gap-3 rounded border border-black/10 px-3 py-2 dark:border-white/15">
              <strong>{nombreTipo[d.tipo]}</strong>
              {d.numero && <span>Nº {d.numero}</span>}
              <span>vence {formatoFecha(d.vencimiento)}</span>
              <Insignia tono={tono[est]}>{texto[est]}</Insignia>
              {d.archivo_id && <a href={`/api/documentos/${d.id}/descargar`} className="underline">Ver archivo</a>}
              {puedeEscribir && (
                <form action={anularDocumento.bind(null, entidad, entidadId, d.id)} className="ml-auto flex gap-2">
                  <input name="motivo" placeholder="Motivo para anular" required minLength={5} className="rounded border border-black/20 bg-transparent px-2 py-1 text-xs dark:border-white/25" />
                  <button className="text-xs underline">Anular</button>
                </form>
              )}
            </li>
          );
        })}
        {vigentes.length === 0 && <li className="opacity-60">Sin documentos vigentes.</li>}
      </ul>
      {historial.length > 0 && (
        <details className="text-sm"><summary className="cursor-pointer">Historial ({historial.length})</summary>
          <ul className="mt-2 space-y-1 opacity-80">
            {historial.map((d) => (
              <li key={d.id}>{nombreTipo[d.tipo]} {d.numero ? `Nº ${d.numero}` : ""} · venció {formatoFecha(d.vencimiento)}{" "}
                {d.archivo_id && <a href={`/api/documentos/${d.id}/descargar`} className="underline">ver</a>}</li>
            ))}
          </ul>
        </details>
      )}
      {puedeEscribir && (
        <form action={subirDocumento.bind(null, entidad, entidadId)} encType="multipart/form-data" className="grid gap-3 rounded border border-black/10 p-3 sm:grid-cols-2 dark:border-white/15">
          <Seleccion label="Tipo" nombre="tipo" opciones={tipos} />
          <Campo label="Número" nombre="numero" />
          <Campo label="Emisión" nombre="emision" tipo="date" />
          <Campo label="Vencimiento" nombre="vencimiento" tipo="date" />
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span>Archivo (PDF, JPG, PNG o WebP · máx. 10 MB) *</span>
            <input name="archivo" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="text-sm" />
          </label>
          <p className="text-xs opacity-60 sm:col-span-2">Si ya hay un documento vigente del mismo tipo, este lo reemplaza y el anterior queda en el historial.</p>
          <div className="sm:col-span-2"><Boton>Subir documento</Boton></div>
        </form>
      )}
    </section>
  );
}
