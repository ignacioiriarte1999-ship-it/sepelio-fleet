"use client";
import Link from "next/link";

/** Error inesperado en una pantalla: se informa sin mostrar detalles técnicos (el registro queda en el servidor). */
export default function ErrorDePantalla({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md space-y-3 px-4 py-16">
      <h1 className="text-xl font-semibold">Algo salió mal</h1>
      <p className="text-sm">No pudimos mostrar esta pantalla. Probá de nuevo; si sigue pasando, avisá a un administrador.</p>
      <div className="flex items-center gap-4">
        <button type="button" onClick={reset} className="min-h-11 rounded-[var(--radio)] bg-[var(--acento)] px-3.5 py-1.5 text-sm font-medium text-[var(--sobre-acento)] md:min-h-9">Reintentar</button>
        <Link href="/" className="text-sm underline">Volver al inicio</Link>
      </div>
    </main>
  );
}
