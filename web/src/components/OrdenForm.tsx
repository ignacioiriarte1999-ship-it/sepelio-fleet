"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Boton } from "@/components/ui";
import { formatoFecha } from "@/lib/fechas";
import { crearOrden } from "@/modules/mantenimiento/actions";
import { contextoVehiculo, type ContextoVehiculo } from "@/modules/mantenimiento/contexto";
import { describirVencimiento } from "@/modules/mantenimiento/vencimiento";

type Op = [string, string];
interface Props {
  vehiculos: Op[]; proveedores: Op[]; hoy: string;
  /** Vehículo y plan que vienen en la dirección (p. ej. desde un aviso de mantenimiento). */
  vehiculoInicial?: string; planInicial?: string;
}

const TIPO: Record<string, string> = { funebre: "Coche fúnebre", traslado: "Unidad de traslado", camioneta: "Camioneta", administrativo: "Administrativo" };
const miles = (n: number) => n.toLocaleString("es-AR");
const etiquetaCampo = "flex flex-col gap-1 text-sm";
const tituloCampo = "font-medium";
const ayuda = "text-xs text-[var(--tinta-2)]";

/** Valor de un campo que se completa solo: si la persona lo cambió a mano, no se le pisa. */
function useAuto(inicial = "") {
  const [valor, setValor] = useState(inicial);
  const auto = useRef(inicial);
  return {
    valor,
    cambiar: setValor,
    /** Lo propone solo si el campo está vacío o todavía tiene lo que se completó antes. */
    proponer(nuevo: string) {
      setValor((actual) => (actual === "" || actual === auto.current ? nuevo : actual));
      auto.current = nuevo;
    },
  };
}

export function OrdenForm({ vehiculos, proveedores, hoy, vehiculoInicial = "", planInicial = "" }: Props) {
  const [vehiculo, setVehiculo] = useState(vehiculoInicial);
  const [ctx, setCtx] = useState<ContextoVehiculo | null>(null);
  const [cargando, setCargando] = useState(!!vehiculoInicial);
  const [fallo, setFallo] = useState(false);
  const [tipo, setTipo] = useState("preventivo");
  const [plan, setPlan] = useState("");
  const km = useAuto();
  const taller = useAuto();
  const descripcion = useAuto();
  const pedido = useRef(0);
  const planPendiente = useRef(planInicial);

  function cargar(id: string) {
    const n = ++pedido.current;
    contextoVehiculo(id)
      .then((c) => {
        if (n !== pedido.current) return; // mientras tanto eligieron otro vehículo
        setCtx(c);
        if (!c) { setFallo(true); return; }
        km.proponer(String(c.vehiculo.km_actual));
        taller.proponer(c.tallerSugerido ?? "");
        // El plan elegido antes (o el que vino en la dirección) puede no aplicar a este vehículo.
        const elegido = planPendiente.current || plan;
        planPendiente.current = "";
        const p = c.planes.find((x) => x.id === elegido);
        setPlan(p ? p.id : "");
        if (p) { setTipo("preventivo"); descripcion.proponer(p.tarea); } else descripcion.proponer("");
      })
      .catch(() => { if (n === pedido.current) setFallo(true); })
      .finally(() => { if (n === pedido.current) setCargando(false); });
  }

  function elegirVehiculo(id: string) {
    setVehiculo(id); setCtx(null); setFallo(false);
    if (!id) { pedido.current++; setCargando(false); return; }
    setCargando(true);
    cargar(id);
  }

  // Si el vehículo vino en la dirección, se buscan sus datos al abrir la pantalla.
  useEffect(() => {
    if (vehiculoInicial) cargar(vehiculoInicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function elegirPlan(id: string) {
    setPlan(id);
    const p = ctx?.planes.find((x) => x.id === id);
    if (p) { setTipo("preventivo"); descripcion.proponer(p.tarea); } else descripcion.proponer("");
  }

  const v = ctx?.vehiculo;
  const pendientes = ctx?.planes.filter((p) => p.venc.estado !== "al_dia") ?? [];

  return (
    <form action={crearOrden} className="grid gap-4 sm:grid-cols-2">
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Vehículo<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <select name="vehiculo_id" value={vehiculo} onChange={(e) => elegirVehiculo(e.target.value)} required className="w-full">
          <option value="">Elegí un vehículo</option>
          {vehiculos.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
        </select>
      </label>
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Tipo</span>
        <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className="w-full">
          <option value="preventivo">Preventivo</option>
          <option value="correctivo">Correctivo</option>
        </select>
      </label>

      {vehiculo && (
        <div aria-live="polite" className="space-y-2 rounded-[var(--radio)] border border-[var(--linea-fuerte)] bg-[var(--superficie)] px-3 py-2.5 text-sm sm:col-span-2">
          {cargando && <p className={ayuda}>Buscando los datos del vehículo…</p>}
          {fallo && <p className={ayuda}>No se pudieron traer los datos del vehículo. Podés completar la orden a mano.</p>}
          {v && (
            <>
              <p><strong>{v.patente}</strong> · {v.marca} {v.modelo}{v.anio ? ` ${v.anio}` : ""} · {TIPO[v.tipo] ?? v.tipo} · {miles(v.km_actual)} km</p>
              {ctx?.ordenAbierta && (
                <p className="border-l-4 border-[var(--aviso)] bg-[var(--aviso-fondo)] px-2 py-1">
                  Ya tiene una orden abierta desde el {formatoFecha(ctx.ordenAbierta.fecha_ingreso)} ({ctx.ordenAbierta.descripcion}).{" "}
                  <Link href={`/mantenimiento/${ctx.ordenAbierta.id}`} className="underline">Ver esa orden</Link>
                </p>
              )}
              <p className={ayuda}>
                {ctx?.ultimaOrden
                  ? <>Último mantenimiento: {formatoFecha(ctx.ultimaOrden.fecha_ingreso)}, {ctx.ultimaOrden.descripcion}{ctx.ultimaOrden.taller ? ` (${ctx.ultimaOrden.taller})` : ""}.</>
                  : "Sin mantenimientos registrados."}
              </p>
              {pendientes.length > 0 && (
                <div>
                  <p className="font-medium">Planes que le tocan</p>
                  <ul className="mt-1 space-y-1">
                    {pendientes.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-x-2">
                        <span className={p.venc.estado === "vencido" ? "font-medium text-[var(--peligro)]" : ""}>{p.tarea}: {describirVencimiento(p.venc)}</span>
                        {plan !== p.id && <button type="button" onClick={() => elegirPlan(p.id)} className="min-h-11 text-xs underline md:min-h-0">Usar este plan</button>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Fecha de ingreso<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <input name="fecha_ingreso" type="date" defaultValue={hoy} required className="w-full" />
      </label>
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Km al ingreso</span>
        <input name="km" type="number" inputMode="numeric" step="1" min={0} value={km.valor} onChange={(e) => km.cambiar(e.target.value)} className="w-full" />
        <span className={ayuda}>{v ? `Último registrado: ${miles(v.km_actual)} km. Corregilo si el tablero marca otro.` : "Opcional. Si lo cargás, valida contra el odómetro"}</span>
      </label>
      <label className={`${etiquetaCampo} sm:col-span-2`}>
        <span className={tituloCampo}>Descripción del trabajo<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <input name="descripcion" value={descripcion.valor} onChange={(e) => descripcion.cambiar(e.target.value)} required maxLength={500} className="w-full" />
      </label>
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Taller</span>
        <select name="proveedor_id" value={taller.valor} onChange={(e) => taller.cambiar(e.target.value)} className="w-full">
          <option value="">—</option>
          {proveedores.map(([id, t]) => <option key={id} value={id}>{t}</option>)}
        </select>
        {ctx?.tallerSugerido && taller.valor === ctx.tallerSugerido && <span className={ayuda}>El de su último mantenimiento.</span>}
      </label>
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Plan que cumple</span>
        <select name="plan_id" value={plan} onChange={(e) => elegirPlan(e.target.value)} disabled={!ctx} className="w-full">
          <option value="">{!vehiculo ? "Elegí primero el vehículo" : ctx && ctx.planes.length === 0 ? "Ningún plan aplica a este vehículo" : "—"}</option>
          {ctx?.planes.map((p) => (
            <option key={p.id} value={p.id}>{p.tarea} ({describirVencimiento(p.venc)})</option>
          ))}
        </select>
      </label>
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Mano de obra ($)</span>
        <input name="costo_mano_obra" type="number" inputMode="decimal" step="0.01" min={0} className="w-full" />
      </label>
      <label className={etiquetaCampo}>
        <span className={tituloCampo}>Repuestos ($)</span>
        <input name="costo_repuestos" type="number" inputMode="decimal" step="0.01" min={0} className="w-full" />
      </label>
      <p className="text-xs opacity-60 sm:col-span-2">Al abrir la orden el vehículo pasa a «en taller» y no puede asignarse. Los costos finales se confirman al cerrarla.</p>
      <div className="sm:col-span-2"><Boton>Abrir orden</Boton></div>
    </form>
  );
}
