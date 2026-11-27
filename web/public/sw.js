// Service worker mínimo. NO cachea páginas, API ni datos de usuarios: la información es privada.
// El trabajo sin conexión de las cargas de combustible NO usa este archivo: la cola vive en IndexedDB
// (src/lib/offline) y se envía sola al volver la señal, con clave de idempotencia por carga.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  /* sin caché a propósito */
});
