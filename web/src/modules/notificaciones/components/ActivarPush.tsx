"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { enviarPushDePrueba, guardarSuscripcionPush, quitarSuscripcionPush } from "../push-actions";

type Estado = "cargando" | "sin_config" | "sin_soporte" | "ios_instalar" | "bloqueadas" | "inactivas" | "activas";

function esIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function instalada() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}
function soportado() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
/** Descripción corta para reconocer el dispositivo (sin datos personales). */
function describirDispositivo() {
  const ua = navigator.userAgent;
  const so = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Otro";
  const nav = /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Edg\//.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Navegador";
  return `${so} · ${nav}`;
}
function claveABytes(b64: string) {
  const s = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
function mismaClave(sub: PushSubscription, clave: Uint8Array) {
  const actual = sub.options.applicationServerKey;
  if (!actual) return false;
  const a = new Uint8Array(actual);
  return a.length === clave.length && a.every((x, i) => x === clave[i]);
}

/**
 * Activar / desactivar las notificaciones push en ESTE dispositivo.
 * compacto: solo un aviso de una línea (en la bandeja), y únicamente si todavía no están activas.
 */
export function ActivarPush({ clavePublica, compacto }: { clavePublica: string | null; compacto?: boolean }) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    (async () => {
      if (!clavePublica) return setEstado("sin_config");
      if (!soportado()) return setEstado(esIOS() && !instalada() ? "ios_instalar" : "sin_soporte");
      if (Notification.permission === "denied") return setEstado("bloqueadas");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        // Se reafirma para el usuario de esta sesión (si el navegador lo usaba otra persona, pasa a este).
        await guardarSuscripcionPush({ ...sub.toJSON(), dispositivo: describirDispositivo() }).catch(() => undefined);
        return setEstado("activas");
      }
      setEstado("inactivas");
    })().catch(() => setEstado("sin_soporte"));
  }, [clavePublica]);

  async function activar() {
    if (!clavePublica) return;
    setOcupado(true); setMensaje(null);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setEstado(permiso === "denied" ? "bloqueadas" : "inactivas");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const clave = claveABytes(clavePublica);
      let sub = await reg.pushManager.getSubscription();
      if (sub && !mismaClave(sub, clave)) { await sub.unsubscribe(); sub = null; }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
      const r = await guardarSuscripcionPush({ ...sub.toJSON(), dispositivo: describirDispositivo() });
      if (!r.ok) { await sub.unsubscribe(); setMensaje({ ok: false, texto: r.error }); return; }
      setEstado("activas");
      setMensaje({ ok: true, texto: "Listo: los avisos nuevos te van a llegar a este dispositivo." });
    } catch {
      setMensaje({ ok: false, texto: "No se pudieron activar. Revisá que el navegador tenga permiso para mostrar notificaciones." });
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true); setMensaje(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await quitarSuscripcionPush(sub.endpoint);
        await sub.unsubscribe();
      }
      setEstado("inactivas");
      setMensaje({ ok: true, texto: "Desactivadas en este dispositivo." });
    } finally {
      setOcupado(false);
    }
  }

  async function probar() {
    setOcupado(true); setMensaje(null);
    try {
      const r = await enviarPushDePrueba();
      setMensaje(r.ok ? { ok: true, texto: r.mensaje ?? "Enviada." } : { ok: false, texto: r.error });
    } finally {
      setOcupado(false);
    }
  }

  const boton = "min-h-11 rounded-[var(--radio)] border border-[var(--linea-fuerte)] px-3.5 py-1.5 text-sm font-medium hover:bg-[var(--lichen)] disabled:opacity-60 md:min-h-9";
  const principal = "min-h-11 rounded-[var(--radio)] bg-[var(--acento)] px-3.5 py-1.5 text-sm font-medium text-[var(--sobre-acento)] hover:bg-[var(--acento-2)] disabled:opacity-60 md:min-h-9";

  if (compacto) {
    if (estado !== "inactivas" && estado !== "ios_instalar") return null;
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radio-panel)] border border-[var(--linea)] bg-[var(--superficie)] px-4 py-3 text-sm">
        <span>Recibí estos avisos como notificaciones en el celular.</span>
        {estado === "inactivas"
          ? <button type="button" onClick={activar} disabled={ocupado} className={principal}>Activar notificaciones</button>
          : <Link href="/notificaciones/preferencias" className="underline">Cómo activarlas en iPhone</Link>}
        {mensaje && <span role="status" className={mensaje.ok ? "w-full" : "w-full text-[var(--peligro)]"}>{mensaje.texto}</span>}
      </div>
    );
  }

  return (
    <section className="space-y-3 text-sm">
      <h2 className="text-base font-semibold">Notificaciones en este dispositivo</h2>
      {estado === "cargando" && <p className="text-[var(--tinta-2)]">Revisando…</p>}
      {estado === "sin_config" && <p>El envío de notificaciones todavía no está configurado. Avisale a un administrador.</p>}
      {estado === "sin_soporte" && <p>Este navegador no permite notificaciones. En el celular usá Chrome (Android) o Safari (iPhone).</p>}
      {estado === "ios_instalar" && (
        <div className="space-y-2">
          <p>En iPhone, las notificaciones funcionan solo con la app agregada a la pantalla de inicio:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Abrí esta página en <strong>Safari</strong>.</li>
            <li>Tocá el botón <strong>Compartir</strong> (el cuadrado con la flecha) y elegí <strong>Agregar a inicio</strong>.</li>
            <li>Abrí Sepelio Fleet desde el ícono nuevo, entrá a Notificaciones → Preferencias y tocá <strong>Activar notificaciones</strong>.</li>
          </ol>
          <p className="text-[var(--tinta-2)]">Hace falta iOS 16.4 o posterior.</p>
        </div>
      )}
      {estado === "bloqueadas" && (
        <p>Las notificaciones están bloqueadas para esta app. Para recibirlas, permitilas en los ajustes del navegador o del celular
          (Ajustes → Notificaciones) y volvé a esta pantalla.</p>
      )}
      {estado === "inactivas" && (
        <>
          <p>Los avisos nuevos (vencimientos, servicios, asignaciones, novedades) te llegan al celular aunque la app esté cerrada.
            El celular te va a pedir permiso.</p>
          <button type="button" onClick={activar} disabled={ocupado} className={principal}>Activar notificaciones</button>
        </>
      )}
      {estado === "activas" && (
        <>
          <p>Activas en este dispositivo. Para recibirlas en otro, entrá desde ahí y activalas.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={probar} disabled={ocupado} className={principal}>Enviar una prueba</button>
            <button type="button" onClick={desactivar} disabled={ocupado} className={boton}>Desactivar en este dispositivo</button>
          </div>
        </>
      )}
      {mensaje && <p role="status" className={mensaje.ok ? "" : "text-[var(--peligro)]"}>{mensaje.texto}</p>}
    </section>
  );
}
