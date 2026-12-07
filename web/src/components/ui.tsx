import Link from "next/link";
import type { ReactNode } from "react";

/** Mensajes de resultado: una franja con borde lateral del color del estado (siempre acompañada de texto). */
export function Aviso({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <p role="alert" className="rounded-[var(--radio)] border-l-4 border-[var(--peligro)] bg-[var(--peligro-fondo)] px-3 py-2 text-sm text-[var(--tinta)]">{error}</p>;
  if (ok) return <p role="status" className="rounded-[var(--radio)] border-l-4 border-[var(--ok)] bg-[var(--ok-fondo)] px-3 py-2 text-sm text-[var(--tinta)]">{ok}</p>;
  return null;
}

export function Campo({ label, nombre, tipo = "text", defecto, requerido, ayuda, modo, paso }: {
  label: string; nombre: string; tipo?: string; defecto?: string | number | null; requerido?: boolean; ayuda?: string;
  modo?: "decimal" | "numeric"; paso?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}{requerido && <span aria-hidden className="text-[var(--peligro)]"> *</span>}</span>
      <input name={nombre} type={tipo} defaultValue={defecto ?? ""} required={requerido} inputMode={modo} step={paso} className="w-full" />
      {ayuda && <span className="text-xs text-[var(--tinta-2)]">{ayuda}</span>}
    </label>
  );
}

export function Seleccion({ label, nombre, opciones, defecto }: {
  label: string; nombre: string; opciones: [string, string][]; defecto?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      <select name={nombre} defaultValue={defecto} className="w-full">
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

/** Acción principal (relleno ciprés) o destructiva (contorno ladrillo, para que no compita con la principal). */
export function Boton({ children, peligro }: { children: ReactNode; peligro?: boolean }) {
  return (
    <button
      className={peligro
        ? "min-h-11 rounded-[var(--radio)] border border-[var(--peligro)] md:min-h-9 bg-transparent px-3.5 py-1.5 text-sm font-medium text-[var(--peligro)] hover:bg-[var(--peligro-fondo)]"
        : "min-h-11 rounded-[var(--radio)] bg-[var(--acento)] md:min-h-9 px-3.5 py-1.5 text-sm font-medium text-[var(--sobre-acento)] hover:bg-[var(--acento-2)]"}
    >
      {children}
    </button>
  );
}

const tonos = {
  ok: ["var(--ok)", "var(--ok-fondo)"], aviso: ["var(--aviso)", "var(--aviso-fondo)"],
  mal: ["var(--peligro)", "var(--peligro-fondo)"], neutro: ["var(--neutro)", "var(--neutro-fondo)"],
} as const;

/** Estado: punto + texto sobre un fondo suave. Nunca depende solo del color. */
export function Insignia({ tono, children }: { tono: keyof typeof tonos; children: ReactNode }) {
  const [fg, bg] = tonos[tono];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium" style={{ color: fg, background: bg }}>
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: fg }} />{children}
    </span>
  );
}

export function Titulo({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h1 className="text-[1.65rem]">{children}</h1>
      {accion}
    </div>
  );
}

/** Subtítulo de sección dentro de una pantalla. */
export function Seccion({ titulo, children, accion }: { titulo: string; children: ReactNode; accion?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">{titulo}</h2>{accion}</div>
      {children}
    </section>
  );
}

/** Botón secundario (contorno) para enlaces de acción. */
/** Acción principal de una pantalla (alta de un registro): relleno de color de marca. */
export const enlacePrincipal = "boton-principal inline-flex min-h-11 items-center md:min-h-9 gap-1.5 rounded-[var(--radio)] bg-[var(--acento)] px-3.5 py-1.5 text-sm font-medium hover:bg-[var(--acento-2)]";

/** Botón principal para formularios sueltos (misma altura táctil que `Boton`). */
export const botonPrincipal = "min-h-11 rounded-[var(--radio)] bg-[var(--acento)] px-3.5 py-1.5 text-sm font-medium text-[var(--sobre-acento)] hover:bg-[var(--acento-2)] md:min-h-9";

export const enlace = "inline-flex min-h-11 items-center md:min-h-9 rounded-[var(--radio)] border border-[var(--linea-fuerte)] bg-[var(--superficie)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--superficie-2)]";

/**
 * Pantalla de alta que todavía no se puede usar porque falta un dato previo (p. ej. no hay vehículos).
 * Explica qué falta y lleva a cargarlo, en vez de mostrar un formulario con listas vacías.
 */
export function FaltanDatos({ titulo, children, enlaces = [] }: { titulo: string; children: ReactNode; enlaces?: { href: string; texto: string }[] }) {
  return (
    <div role="status" className="space-y-3 rounded-[var(--radio)] border border-[var(--linea-fuerte)] bg-[var(--superficie)] px-4 py-4 text-sm">
      <p className="font-semibold">{titulo}</p>
      <div className="text-[var(--tinta-2)]">{children}</div>
      {enlaces.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {enlaces.map((e, i) => <Link key={e.href} href={e.href} className={i === 0 ? enlacePrincipal : enlace}>{e.texto}</Link>)}
        </div>
      )}
    </div>
  );
}
