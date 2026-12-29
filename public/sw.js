const CACHE = "yardcheck-shell-v3";
const SHELL = [
  "/login",
  "/operator",
  "/operator/tickets",
  "/operator/me",
  "/operator/offline-check",
  "/manifest.json",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

function driverCacheKey(request) {
  const driver = request.headers.get("x-yardcheck-driver") || "anon";
  return new Request(`${request.url}::${driver}`, { method: "GET" });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isDriverApi =
    url.pathname === "/api/machines" ||
    url.pathname === "/api/auth/me" ||
    url.pathname === "/api/drivers" ||
    url.pathname === "/api/operator/home" ||
    url.pathname.startsWith("/api/check-items") ||
    url.pathname.startsWith("/api/operator/machines/") ||
    url.pathname.includes("/tickets") ||
    url.pathname.startsWith("/api/uploads/");

  if (isDriverApi) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(driverCacheKey(request), copy)).catch(() => {});
          return response;
        })
        .catch(() =>
          caches.match(driverCacheKey(request)).then((cached) => cached || caches.match(request)),
        ),
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (url.pathname.startsWith("/operator/check/")) {
            return caches.match("/operator/offline-check");
          }
          return caches.match("/operator") || caches.match("/login");
        }),
      ),
  );
});

self.addEventListener("sync", (event) => {
  if (event.tag !== "yardcheck-outbox") return;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((clients) => {
      clients.forEach((client) => client.postMessage({ type: "yardcheck-sync" }));
    }),
  );
});
