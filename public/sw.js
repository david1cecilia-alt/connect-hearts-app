// Service worker de Connect Hearts: SOLO notificaciones push.
// No guarda nada en caché ni intercepta peticiones (la app necesita internet).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Connect Hearts", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Connect Hearts";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || undefined,
      renotify: data.tag === "alert" || data.tag === "chat",
      // El aviso de "Necesito que estés conmigo" se queda fijo y vibra más largo
      // (la vibración solo la respeta Android; iPhone usa la suya).
      requireInteraction: data.tag === "alert",
      vibrate: data.tag === "alert" ? [500, 150, 500, 150, 900] : undefined,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
