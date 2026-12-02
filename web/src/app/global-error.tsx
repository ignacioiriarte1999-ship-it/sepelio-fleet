"use client";

/** Último recurso: falla el diseño base de la aplicación. Estilos en línea porque la hoja de estilos puede no haberse cargado. */
export default function ErrorGlobal({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "4rem 1rem", background: "#f2f5f3", color: "#16231f" }}>
        <main style={{ maxWidth: "28rem", margin: "0 auto" }}>
          <h1 style={{ fontSize: "1.25rem" }}>Algo salió mal</h1>
          <p style={{ fontSize: "0.9rem" }}>La aplicación tuvo un problema inesperado. Probá de nuevo; si sigue pasando, avisá a un administrador.</p>
          <button type="button" onClick={reset} style={{ padding: "0.6rem 1rem", background: "#1f4a3f", color: "#fff", border: 0, borderRadius: 6, fontSize: "0.9rem" }}>Reintentar</button>
        </main>
      </body>
    </html>
  );
}
