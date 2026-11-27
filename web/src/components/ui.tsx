import type { ReactNode } from "react";

export function Aviso({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <p role="alert" className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p>;
  if (ok) return <p role="status" className="rounded border border-green-600/40 bg-green-600/10 px-3 py-2 text-sm text-green-800 dark:text-green-300">{ok}</p>;
  return null;
}

const base = "w-full rounded border border-black/20 bg-transparent px-3 py-2 text-sm dark:border-white/25";

export function Campo({ label, nombre, tipo = "text", defecto, requerido, ayuda, modo, paso }: {
  label: string; nombre: string; tipo?: string; defecto?: string | number | null; requerido?: boolean; ayuda?: string;
  modo?: "decimal" | "numeric"; paso?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{label}{requerido && " *"}</span>
      <input name={nombre} type={tipo} defaultValue={defecto ?? ""} required={requerido} inputMode={modo} step={paso} className={base} />
      {ayuda && <span className="text-xs opacity-60">{ayuda}</span>}
    </label>
  );
}

export function Seleccion({ label, nombre, opciones, defecto }: {
  label: string; nombre: string; opciones: [string, string][]; defecto?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{label}</span>
      <select name={nombre} defaultValue={defecto} className={base}>
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

export function Boton({ children, peligro }: { children: ReactNode; peligro?: boolean }) {
  return (
    <button className={`rounded px-3 py-2 text-sm font-medium text-white ${peligro ? "bg-red-700" : "bg-[var(--acento)]"}`}>
      {children}
    </button>
  );
}

export function Insignia({ tono, children }: { tono: "ok" | "aviso" | "mal" | "neutro"; children: ReactNode }) {
  const c = { ok: "bg-green-600/15 text-green-800 dark:text-green-300", aviso: "bg-amber-500/20 text-amber-800 dark:text-amber-300",
              mal: "bg-red-600/15 text-red-800 dark:text-red-300", neutro: "bg-black/10 dark:bg-white/10" }[tono];
  return <span className={`rounded-full px-2 py-0.5 text-xs ${c}`}>{children}</span>;
}

export function Titulo({ children, accion }: { children: ReactNode; accion?: ReactNode }) {
  return <div className="mb-4 flex items-center justify-between gap-3"><h1 className="text-xl font-semibold">{children}</h1>{accion}</div>;
}

export const enlace = "rounded border border-black/20 px-3 py-1.5 text-sm dark:border-white/25";
