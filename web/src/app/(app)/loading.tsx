/**
 * Lo que se ve mientras la pantalla elegida se arma en el servidor.
 *
 * Sin esto, al tocar una opción del menú no pasa nada visible hasta que el servidor termina de
 * consultar y renderizar: casi un segundo mirando la pantalla anterior, que se siente como que la
 * app se colgó. Con esto el marco aparece al instante —el menú ya marca dónde estás— y el contenido
 * entra cuando llega. El tiempo es parecido; la espera deja de ser muda.
 *
 * Next lo usa como respaldo de Suspense para todo (app): no hay que acordarse de ponerlo por página.
 */
export default function Cargando() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Cargando la pantalla…</span>
      {/* Mismo alto y margen que <Titulo>, para que nada salte cuando llega el contenido. */}
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="h-[1.65rem] w-52 max-w-[60%] rounded bg-[var(--superficie-2)]" />
        <div className="h-9 w-36 rounded-[var(--radio)] bg-[var(--superficie-2)]" />
      </div>
      <div className="mb-3 h-10 rounded-[var(--radio)] bg-[var(--superficie-2)]" />
      <div className="space-y-2">
        {/* Ocho renglones: alcanza para llenar el alto típico sin inventar una tabla que quizá no venga. */}
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-11 rounded-[var(--radio)] bg-[var(--superficie-2)]" />
        ))}
      </div>
    </div>
  );
}
