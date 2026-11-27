"use client";

export function BotonImprimir() {
  return <button type="button" onClick={() => window.print()} className="no-print rounded border border-black/20 px-3 py-1.5 text-sm dark:border-white/25">Imprimir</button>;
}
