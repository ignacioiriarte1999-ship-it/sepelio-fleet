"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { almacenIndexedDB } from "@/lib/offline/idb";
import { crearCola, type ItemCola, type ResultadoEnvio } from "@/lib/offline/cola";

type Op = [string, string];
interface Props {
  usuarioId: string; esChofer: boolean; fechaInicial: string;
  vehiculos: Op[]; choferes: Op[]; proveedores: Op[]; medios: Op[];
  /** Último km registrado de cada vehículo y chofer de su asignación en curso (para ayudar, no para validar). */
  kmActual?: Record<string, number>; choferSugerido?: Record<string, string>;
  /** Combustibles que usa cada vehículo. Si usa más de uno, hay que elegir cuál se cargó. */
  combustibles?: Record<string, string[]>;
}
const CAMPOS = ["vehiculo_id", "chofer_id", "fecha_hora", "km", "litros", "importe_total", "medio_pago", "proveedor_id", "nro_comprobante", "combustible"] as const;
const NOMBRE_COMB: Record<string, string> = { nafta: "Nafta", gasoil: "Gasoil", gnc: "GNC" };
const clase = "w-full rounded border border-[var(--borde-campo)] bg-transparent px-3 py-2 text-sm";

/** Más km que esto entre dos cargas suele ser un error de tipeo (un dígito de más): se avisa, no se bloquea. */
const SALTO_KM = 5000;
const miles = (n: number) => n.toLocaleString("es-AR");
const pesos = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });

type Envio = ResultadoEnvio & { aviso?: string | null; sesion?: boolean };

/** Envía una carga al servidor. Distingue «rechazada» (no reintentar) de «sin red / caído» (reintentar). */
async function enviar(datos: Record<string, string>, id: string): Promise<Envio> {
  try {
    const r = await fetch("/api/combustible/registrar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...datos, id_cliente: id }) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; aviso?: string | null };
    if (r.ok && j.ok) return { tipo: "ok", aviso: j.aviso };
    if (r.status === 401) return { tipo: "reintentar", sesion: true };
    if (r.status === 400 || r.status === 403 || r.status === 413 || r.status === 422) return { tipo: "rechazo", error: j.error ?? "La carga fue rechazada" };
    return { tipo: "reintentar" };
  } catch {
    return { tipo: "reintentar" };
  }
}

export function CargaForm({ usuarioId, esChofer, fechaInicial, vehiculos, choferes, proveedores, medios, kmActual = {}, choferSugerido = {}, combustibles = {} }: Props) {
  const router = useRouter();
  const cola = useMemo(() => crearCola(almacenIndexedDB()), []);
  const [idCliente, setIdCliente] = useState(() => crypto.randomUUID());
  const [pendientes, setPendientes] = useState<ItemCola[]>([]);
  const [msg, setMsg] = useState<{ tono: "ok" | "error" | "aviso"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enSync = useRef(false);
  const etiqueta = useMemo(() => Object.fromEntries(vehiculos), [vehiculos]);
  // Con un solo vehículo posible (p. ej. el chofer con su asignación) se elige solo; si no, hay que elegirlo a propósito.
  const vehiculoInicial = vehiculos.length === 1 ? vehiculos[0]![0] : "";
  const [vehiculo, setVehiculo] = useState(vehiculoInicial);
  const [chofer, setChofer] = useState(choferSugerido[vehiculoInicial] ?? "");
  const [km, setKm] = useState("");
  const [litros, setLitros] = useState("");
  const [importe, setImporte] = useState("");
  const [combustible, setCombustible] = useState("");
  const delVehiculo = vehiculo ? combustibles[vehiculo] ?? [] : [];
  // Con un solo combustible no se pregunta; con varios, el que se elija (vacío hasta elegir).
  const combElegido = delVehiculo.length === 1 ? delVehiculo[0]! : delVehiculo.includes(combustible) ? combustible : "";
  const esGnc = combElegido === "gnc";
  const ultimoKm = vehiculo ? kmActual[vehiculo] : undefined;
  const kmNum = Number(km);
  const precioLitro = Number(litros) > 0 && Number(importe) > 0 ? Number(importe) / Number(litros) : null;

  function elegirVehiculo(id: string) {
    // Si el chofer estaba vacío o era el sugerido del vehículo anterior, se propone el del nuevo vehículo.
    if (!chofer || chofer === choferSugerido[vehiculo]) setChofer(choferSugerido[id] ?? "");
    setVehiculo(id);
    setCombustible("");
  }
  function limpiar() { setVehiculo(vehiculoInicial); setChofer(choferSugerido[vehiculoInicial] ?? ""); setKm(""); setLitros(""); setImporte(""); setCombustible(""); }

  const refrescar = useCallback(async () => { try { setPendientes(await cola.delUsuario(usuarioId)); } catch { /* IndexedDB no disponible */ } }, [cola, usuarioId]);

  const sincronizar = useCallback(async () => {
    if (enSync.current) return;
    enSync.current = true;
    try {
      const r = await cola.sincronizar(usuarioId, (i) => enviar(i.datos, i.id));
      if (r.enviadas > 0) setMsg({ tono: "ok", texto: `Se enviaron ${r.enviadas} carga(s) guardadas sin conexión.` });
      if (r.rechazadas > 0) setMsg({ tono: "error", texto: `${r.rechazadas} carga(s) fueron rechazadas por el sistema: revisalas abajo.` });
    } catch { /* sin almacenamiento local */ } finally { enSync.current = false; await refrescar(); }
  }, [cola, usuarioId, refrescar]);

  useEffect(() => {
    const iniciar = async () => {
      await cola.purgarVencidos().catch(() => undefined);
      await refrescar();
      if (navigator.onLine) await sincronizar();
    };
    void iniciar();
    const al = () => void sincronizar();
    window.addEventListener("online", al);
    return () => window.removeEventListener("online", al);
  }, [cola, refrescar, sincronizar]);

  async function alEnviar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    const datos: Record<string, string> = {};
    for (const c of CAMPOS) datos[c] = String(f.get(c) ?? "");
    datos.tanque_lleno = f.get("tanque_lleno") === "on" ? "on" : "";
    setOcupado(true); setMsg(null);
    const r: Envio = navigator.onLine ? await enviar(datos, idCliente) : { tipo: "reintentar" };
    if (r.tipo === "ok") { router.push(`/combustible?ok=${encodeURIComponent(r.aviso ?? "Carga registrada")}`); return; }
    if (r.tipo === "rechazo") { setOcupado(false); setMsg({ tono: "error", texto: r.error }); return; }
    // Sin señal, sesión vencida o servidor caído: se guarda en el dispositivo y se envía sola al volver.
    try {
      await cola.encolar(usuarioId, idCliente, datos);
      setIdCliente(crypto.randomUUID());
      form.reset(); limpiar();
      setMsg({ tono: "aviso", texto: r.sesion ? "Tu sesión venció. La carga quedó guardada en este dispositivo: ingresá de nuevo y se enviará sola." : "Sin conexión. La carga quedó guardada en este dispositivo y se enviará sola cuando vuelva la señal. No cierres sesión hasta entonces." });
      await refrescar();
    } catch {
      setMsg({ tono: "error", texto: "No hay conexión y no se pudo guardar en el dispositivo. Anotá los datos y cargalos cuando tengas señal." });
    }
    setOcupado(false);
  }

  // Sin un vehículo donde cargar (p. ej. un chofer sin asignación en curso) no se muestra el formulario; sí los envíos pendientes.
  const hayDondeCargar = vehiculos.length > 0;
  const rechazadas = pendientes.filter((p) => p.estado === "rechazada");
  const enEspera = pendientes.filter((p) => p.estado === "pendiente");

  return (
    <div className="space-y-6">
      {msg && <p role={msg.tono === "error" ? "alert" : "status"} className={`rounded border px-3 py-2 text-sm ${msg.tono === "error" ? "border-red-500/40 bg-red-500/10" : msg.tono === "ok" ? "border-green-600/40 bg-green-600/10" : "border-amber-500/40 bg-amber-500/10"}`}>{msg.texto}</p>}

      {hayDondeCargar && <form onSubmit={alEnviar} className="grid gap-4">
        <label className="flex flex-col gap-1 text-sm"><span>Vehículo *</span>
          <select name="vehiculo_id" required value={vehiculo} onChange={(e) => elegirVehiculo(e.target.value)} className={clase}>
            {vehiculos.length > 1 && <option value="" disabled>Elegí el vehículo</option>}
            {vehiculos.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select></label>
        {!esChofer && <label className="flex flex-col gap-1 text-sm"><span>Chofer</span>
          <select name="chofer_id" value={chofer} onChange={(e) => setChofer(e.target.value)} className={clase}><option value="">— sin chofer —</option>{choferes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          {chofer && chofer === choferSugerido[vehiculo] && <span className="text-xs opacity-60">Es el chofer de la asignación en curso de este vehículo.</span>}</label>}
        <label className="flex flex-col gap-1 text-sm"><span>Fecha y hora *</span><input name="fecha_hora" type="datetime-local" defaultValue={fechaInicial} required className={clase} /></label>
        <label className="flex flex-col gap-1 text-sm"><span>Kilometraje del tablero</span>
          <input name="km" type="number" inputMode="numeric" step="1" min="0" value={km} onChange={(e) => setKm(e.target.value)} className={clase} />
          {/* Sin asterisco y sin `required`: si no se tiene el número, dejarlo vacío es mejor que
              inventarlo. La carga se registra igual y el odómetro del vehículo no se toca. */}
          <span className="text-xs opacity-60" aria-live="polite">
            {km === "" ? (ultimoKm === undefined
                ? "Si no lo tenés a mano, dejalo vacío: la carga se registra igual, sin tocar el odómetro."
                : `Último registrado: ${miles(ultimoKm)} km. Si no lo tenés a mano, dejalo vacío.`)
              : ultimoKm === undefined ? "Debe ser igual o mayor al último registrado del vehículo."
              : kmNum < ultimoKm ? <strong className="text-[var(--peligro)]">Es menor al último registrado ({miles(ultimoKm)} km): revisá el número.</strong>
              : kmNum - ultimoKm > SALTO_KM ? <strong className="text-[var(--aviso)]">Son {miles(kmNum - ultimoKm)} km más que el último registro ({miles(ultimoKm)} km): ¿está bien el número?</strong>
              : `${miles(kmNum - ultimoKm)} km desde el último registro (${miles(ultimoKm)} km).`}
          </span></label>
        {delVehiculo.length > 1 ? (
          <fieldset className="flex flex-col gap-1 text-sm">
            <legend className="mb-1">¿Qué cargaste? *</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {delVehiculo.map((c) => (
                <label key={c} className="flex min-h-11 items-center gap-2"><input type="radio" name="combustible" value={c} required checked={combustible === c} onChange={() => setCombustible(c)} className="size-5" />{NOMBRE_COMB[c] ?? c}</label>
              ))}
            </div>
            <span className="text-xs opacity-60">Este vehículo usa {delVehiculo.map((c) => NOMBRE_COMB[c] ?? c).join(" y ")}.</span>
          </fieldset>
        ) : <input type="hidden" name="combustible" value={combElegido} />}
        <label className="flex flex-col gap-1 text-sm"><span>{esGnc ? "Metros cúbicos (m³) *" : "Litros *"}</span><input name="litros" type="number" inputMode="decimal" step="0.01" min="0.01" max="999" required value={litros} onChange={(e) => setLitros(e.target.value)} className={clase} /></label>
        <label className="flex flex-col gap-1 text-sm"><span>Importe total ($) *</span><input name="importe_total" type="number" inputMode="decimal" step="0.01" min="0.01" required value={importe} onChange={(e) => setImporte(e.target.value)} className={clase} />
          {precioLitro !== null && <span className="text-xs opacity-60" aria-live="polite">Precio por {esGnc ? "m³" : "litro"}: {pesos(precioLitro)}</span>}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tanque_lleno" className="size-5" /> Llené el tanque</label>
        <label className="flex flex-col gap-1 text-sm"><span>Medio de pago</span><select name="medio_pago" className={clase}><option value="">—</option>{medios.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        {!esChofer && <label className="flex flex-col gap-1 text-sm"><span>Estación</span><select name="proveedor_id" className={clase}><option value="">—</option>{proveedores.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>}
        <label className="flex flex-col gap-1 text-sm"><span>Nº de comprobante</span><input name="nro_comprobante" className={clase} /></label>
        <button disabled={ocupado} className="min-h-11 rounded-[var(--radio)] bg-[var(--acento)] px-3 py-2 text-sm font-medium text-[var(--sobre-acento)] hover:bg-[var(--acento-2)] disabled:opacity-60">{ocupado ? "Enviando…" : "Registrar carga"}</button>
        <p className="text-xs opacity-60">Si no hay señal, la carga se guarda en este dispositivo y se envía sola al reconectar. La pantalla debe estar abierta antes de perder la señal.</p>
      </form>}

      {enEspera.length > 0 && (
        <section className="space-y-2 text-sm"><h2 className="font-semibold">Pendientes de envío ({enEspera.length})</h2>
          <ul className="space-y-1">{enEspera.map((i) => <li key={i.id}>{etiqueta[i.datos.vehiculo_id ?? ""] ?? "Vehículo"} · {i.datos.litros} {i.datos.combustible === "gnc" ? "m³" : "L"} · {i.datos.km ? `${i.datos.km} km` : "sin km"}</li>)}</ul>
          <button type="button" onClick={() => void sincronizar()} className="min-h-11 rounded-[var(--radio)] border border-[var(--linea-fuerte)] px-3 py-1.5 md:min-h-9">Reintentar ahora</button></section>
      )}
      {rechazadas.length > 0 && (
        <section className="space-y-2 text-sm"><h2 className="font-semibold text-red-700 dark:text-red-300">Rechazadas por el sistema ({rechazadas.length})</h2>
          <ul className="space-y-2">{rechazadas.map((i) => (
            <li key={i.id} className="rounded border border-red-500/40 px-3 py-2"><div>{etiqueta[i.datos.vehiculo_id ?? ""] ?? "Vehículo"} · {i.datos.litros} {i.datos.combustible === "gnc" ? "m³" : "L"} · {i.datos.km ? `${i.datos.km} km` : "sin km"}</div><div className="opacity-80">{i.error}</div>
              <button type="button" onClick={() => void cola.descartar(usuarioId, i.id).then(refrescar)} className="mt-1 underline">Descartar</button></li>))}</ul>
          <p className="text-xs opacity-60">Corregí el dato (p. ej. el kilometraje) cargando la carga de nuevo, y descartá la rechazada.</p></section>
      )}
    </div>
  );
}
