// Service worker mínimo. NO cachea páginas, API ni datos de usuarios: la información es privada.
// El trabajo sin conexión de las cargas de combustible NO usa este archivo: la cola vive en IndexedDB
// (src/lib/offline) y se envía sola al volver la señal, con clave de idempotencia por carga.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  /* sin caché a propósito */
});

// Notificaciones push (src/lib/push.ts arma el contenido: t = título, b = texto, u = ruta, g = id del aviso).
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { t: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.t || "Sepelio Fleet", {
      body: d.b || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",   // Android: la silueta que se ve en la barra de notificaciones
      tag: d.g || undefined,          // el mismo aviso no se muestra dos veces
      lang: "es-AR",
      data: { url: typeof d.u === "string" && d.u.startsWith("/") && !d.u.startsWith("//") ? d.u : "/notificaciones" },
    }),
  );
});

// Al tocarla: abre la app en el aviso (reusa una ventana abierta si la hay).
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL((e.notification.data && e.notification.data.url) || "/notificaciones", self.location.origin);
  if (destino.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const v of ventanas) {
        if (new URL(v.url).origin === self.location.origin && "focus" in v) {
          await v.focus();
          if ("navigate" in v) await v.navigate(destino.href).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(destino.href);
    })(),
  );
});
