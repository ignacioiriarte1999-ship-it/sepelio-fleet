import Link from "next/link";
import type { ReactNode } from "react";

const bordes = { neutro: "border-black/10 dark:border-white/15", ok: "border-green-600/50", aviso: "border-amber-500/60", mal: "border-red-600/60" } as const;

/** Indicador del tablero: valor grande, detalle y enlace al listado que lo respalda. */
export function Tarjeta({ titulo, valor, detalle, href, tono = "neutro" }: {
  titulo: string; valor: ReactNode; detalle?: ReactNode; href?: string; tono?: keyof typeof bordes;
}) {
  const cuerpo = (
    <div className={`h-full rounded border px-4 py-3 ${bordes[tono]} ${href ? "hover:bg-black/5 dark:hover:bg-white/5" : ""}`}>
      <div className="text-xs uppercase tracking-wide opacity-60">{titulo}</div>
      <div className="mt-1 text-2xl font-semibold">{valor}</div>
      {detalle && <div className="mt-1 text-xs opacity-70">{detalle}</div>}
    </div>
  );
  return href ? <Link href={href} className="block">{cuerpo}</Link> : cuerpo;
}
