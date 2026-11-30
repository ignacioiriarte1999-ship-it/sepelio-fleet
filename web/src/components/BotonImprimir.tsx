"use client";
import { enlace } from "@/components/ui";

export function BotonImprimir() {
  return <button type="button" onClick={() => window.print()} className={`no-print ${enlace}`}>Imprimir</button>;
}
