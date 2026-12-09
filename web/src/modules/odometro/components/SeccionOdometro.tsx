import { Boton, Campo, Insignia } from "@/components/ui";
import { ahoraLocalAR, formatoFechaHora } from "@/lib/fechas";
import type { RendimientoFila } from "@/modules/combustible/queries";
import { anularLectura, registrarLecturaManual } from "../actions";
import type { LecturaFila } from "../queries";

export function SeccionOdometro({ vehiculoId, lecturas, rendimiento, puedeEscribir, esAdmin }: {
  vehiculoId: string; lecturas: LecturaFila[]; rendimiento: RendimientoFila[]; puedeEscribir: boolean; esAdmin: boolean;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Kilometraje</h2>
      <ul className="space-y-1 text-sm">
        {lecturas.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-3">
            <span className="w-32">{formatoFechaHora(l.fecha_hora)}</span>
            <strong className="w-24">{l.km.toLocaleString("es-AR")} km</strong>
            <Insignia tono="neutro">{l.origen}</Insignia>
            {l.requiere_revision && <span title={l.motivo_revision ?? ""}><Insignia tono="aviso">revisar</Insignia></span>}
            {esAdmin && l.origen === "manual" && (
              <form action={anularLectura.bind(null, vehiculoId, l.id)} className="ml-auto flex gap-2">
                <input name="motivo" placeholder="Motivo" required minLength={5} className="w-32 rounded border border-[var(--borde-campo)] bg-transparent px-2 py-1 text-xs" />
                <button className="text-xs underline">Anular</button>
              </form>
            )}
          </li>
        ))}
        {lecturas.length === 0 && <li className="opacity-60">Sin lecturas todavía.</li>}
      </ul>
      {puedeEscribir && (
        <form action={registrarLecturaManual.bind(null, vehiculoId)} className="flex flex-wrap items-end gap-3">
          <Campo label="Km" nombre="km" tipo="number" modo="numeric" paso="1" requerido />
          <Campo label="Fecha y hora" nombre="fecha_hora" tipo="datetime-local" defecto={ahoraLocalAR()} requerido />
          <Boton>Registrar lectura</Boton>
        </form>
      )}
      {rendimiento.length > 0 && (
        <div className="space-y-1">
          <h3 className="font-medium">Rendimiento (tanque lleno a tanque lleno)</h3>
          {new Set(rendimiento.map((r) => r.combustible)).size > 1 && (
            <p className="text-xs opacity-70">Se calcula por separado para cada combustible. Como el vehículo alterna entre ellos, los km de cada tramo incluyen lo recorrido con el otro: tomalo como aproximado.</p>
          )}
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-1">Hasta</th><th>Km</th><th>Combustible</th><th>Cantidad</th><th>Km por unidad</th><th>$/km</th></tr></thead>
            <tbody>
              {rendimiento.map((r) => (
                <tr key={r.carga_id} className="border-b border-black/5 dark:border-white/10">
                  <td className="py-1">{formatoFechaHora(r.fecha_hora)}</td><td>{r.km_recorridos}</td><td>{r.combustible === "gnc" ? "GNC" : r.combustible === "nafta" ? "Nafta" : "Gasoil"}</td><td>{r.litros} {r.combustible === "gnc" ? "m³" : "L"}</td>
                  <td>{r.km_por_litro ?? "—"}</td><td>{r.combustible_por_km ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
