"use client";
import { useMemo, useRef, useState } from "react";
import { Boton } from "@/components/ui";
import { crearPlan } from "@/modules/mantenimiento/actions";

export interface VehiculoPlan { id: string; patente: string; tipo: string; marca: string; modelo: string; km_actual: number }
export interface PlanExistente { id: string; tarea: string; vehiculo_id: string | null; tipo_vehiculo: string | null; intervalo_km: number | null; intervalo_dias: number | null; patente: string | null }
interface Props { vehiculos: VehiculoPlan[]; planes: PlanExistente[]; tipos: [string, string][] }

const miles = (n: number) => n.toLocaleString("es-AR");
const norm = (s: string) => s.trim().toLocaleLowerCase("es-AR").normalize("NFD").replace(/[̀-ͯ]/g, "");
const etiquetaCampo = "flex flex-col gap-1 text-sm";
const ayuda = "text-xs text-[var(--tinta-2)]";
const cada = (p: { intervalo_km: number | null; intervalo_dias: number | null }) =>
  [p.intervalo_km && `${miles(p.intervalo_km)} km`, p.intervalo_dias && `${p.intervalo_dias} días`].filter(Boolean).join(" o ");

export function PlanForm({ vehiculos, planes, tipos }: Props) {
  const nombreTipo = useMemo(() => Object.fromEntries(tipos), [tipos]);
  const [vehiculoId, setVehiculoId] = useState("");
  const [tipoElegido, setTipoElegido] = useState("");
  const [tarea, setTarea] = useState("");
  const [km, setKm] = useState("");
  const [dias, setDias] = useState("");
  const auto = useRef({ km: "", dias: "" });

  const vehiculo = vehiculos.find((v) => v.id === vehiculoId) ?? null;
  // Con un vehículo elegido, el plan es de ese vehículo: el tipo se muestra pero no se guarda.
  const tipo = vehiculo ? vehiculo.tipo : tipoElegido;
  const alcance = vehiculo ? `a ${vehiculo.patente}` : tipo ? `a todos los «${nombreTipo[tipo] ?? tipo}»` : "";

  /** Planes que ya cubren lo elegido: los propios del vehículo y los de su tipo. */
  const yaAplican = planes.filter((p) =>
    vehiculo ? p.vehiculo_id === vehiculo.id || (!p.vehiculo_id && p.tipo_vehiculo === vehiculo.tipo)
    : tipo ? !p.vehiculo_id && p.tipo_vehiculo === tipo : false);
  const repetido = tarea.trim() ? yaAplican.find((p) => norm(p.tarea) === norm(tarea)) : undefined;
  const tareas = useMemo(() => [...new Set(planes.map((p) => p.tarea))].sort((a, b) => a.localeCompare(b, "es")), [planes]);

  function elegirTarea(valor: string) {
    setTarea(valor);
    // Si la tarea ya existe en otro plan, se proponen sus intervalos (prefiriendo uno del mismo tipo de vehículo).
    const iguales = planes.filter((p) => norm(p.tarea) === norm(valor));
    if (!iguales.length) return;
    const modelo = iguales.find((p) => p.tipo_vehiculo === tipo || vehiculos.find((v) => v.id === p.vehiculo_id)?.tipo === tipo) ?? iguales[0]!;
    const nuevoKm = modelo.intervalo_km ? String(modelo.intervalo_km) : "";
    const nuevoDias = modelo.intervalo_dias ? String(modelo.intervalo_dias) : "";
    setKm((a) => (a === "" || a === auto.current.km ? nuevoKm : a));
    setDias((a) => (a === "" || a === auto.current.dias ? nuevoDias : a));
    auto.current = { km: nuevoKm, dias: nuevoDias };
  }

  return (
    <form action={crearPlan} className="grid gap-3 rounded border border-black/10 p-3 sm:grid-cols-2 dark:border-white/15">
      <label className={etiquetaCampo}>
        <span className="font-medium">Vehículo</span>
        <select name="vehiculo_id" value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)} className="w-full">
          <option value="">— (plan para un tipo de vehículo)</option>
          {vehiculos.map((v) => <option key={v.id} value={v.id}>{v.patente} · {v.marca} {v.modelo}</option>)}
        </select>
      </label>
      <label className={etiquetaCampo}>
        <span className="font-medium">Tipo de vehículo</span>
        <select name="tipo_vehiculo" value={tipo} onChange={(e) => setTipoElegido(e.target.value)} disabled={!!vehiculo} className="w-full">
          <option value="">—</option>
          {tipos.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
        {vehiculo && <span className={ayuda}>El de {vehiculo.patente}. El plan aplica solo a ese vehículo.</span>}
      </label>

      {(vehiculo || tipo) && (
        <div aria-live="polite" className="space-y-1 rounded-[var(--radio)] border border-[var(--linea-fuerte)] bg-[var(--superficie)] px-3 py-2.5 text-sm sm:col-span-2">
          {vehiculo && <p><strong>{vehiculo.patente}</strong> · {vehiculo.marca} {vehiculo.modelo} · {nombreTipo[vehiculo.tipo] ?? vehiculo.tipo} · {miles(vehiculo.km_actual)} km</p>}
          {yaAplican.length > 0 ? (
            <>
              <p className="font-medium">Planes que ya aplican {alcance}</p>
              <ul className="list-inside list-disc">
                {yaAplican.map((p) => (
                  <li key={p.id}>{p.tarea}: cada {cada(p)} {p.vehiculo_id ? `(de ${p.patente ?? "este vehículo"})` : `(de todos los «${nombreTipo[p.tipo_vehiculo ?? ""] ?? p.tipo_vehiculo}»)`}</li>
                ))}
              </ul>
            </>
          ) : <p className={ayuda}>Todavía no hay planes que apliquen {alcance}.</p>}
        </div>
      )}

      <label className={`${etiquetaCampo} sm:col-span-2`}>
        <span className="font-medium">Tarea<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <input name="tarea" value={tarea} onChange={(e) => elegirTarea(e.target.value)} list="tareas-planes" required maxLength={200} autoComplete="off" className="w-full" />
        <datalist id="tareas-planes">{tareas.map((t) => <option key={t} value={t} />)}</datalist>
        {repetido
          ? <span role="status" className="text-xs text-[var(--peligro)]">Ya hay un plan «{repetido.tarea}» que aplica {alcance} (cada {cada(repetido)}). Si creás otro, el aviso va a llegar dos veces.</span>
          : tareas.length > 0 && <span className={ayuda}>Elegí una de la lista para copiar sus intervalos, o escribí una nueva.</span>}
      </label>
      <label className={etiquetaCampo}>
        <span className="font-medium">Cada (km)</span>
        <input name="intervalo_km" type="number" inputMode="numeric" step="1" min={1} value={km} onChange={(e) => setKm(e.target.value)} className="w-full" />
      </label>
      <label className={etiquetaCampo}>
        <span className="font-medium">Cada (días)</span>
        <input name="intervalo_dias" type="number" inputMode="numeric" step="1" min={1} value={dias} onChange={(e) => setDias(e.target.value)} className="w-full" />
      </label>
      <div className="sm:col-span-2"><Boton>Crear plan</Boton></div>
    </form>
  );
}
