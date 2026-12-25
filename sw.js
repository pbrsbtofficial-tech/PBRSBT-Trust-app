const CACHE_NAME = "pbrsbt-pwa-v11";
const APP_SHELL = [
  "./",
  "./index.html",
  "./offline.html",
  "./manifest.webmanifest",
  "./style.css",
  "./pwa-install.js",
  "./trust-logo.webp",
  "./trust-icon-192.png",
  "./trust-icon-512.png",
  "./pbrsbt-app-icon.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL))
  );
  // Activate first install immediately; upgrades wait for the member to tap Update App.
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener("message", event => { if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("pbrsbt-pwa-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        return fresh;
      } catch (error) {
        const cachedPage = await caches.match(request);
        return cachedPage || caches.match("./offline.html");
      }
    })());
    return;
  }

  // Cache only static same-origin assets; never cache authenticated API responses.
  if (/\.(?:css|js|png|jpe?g|webp|svg|woff2?)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response && response.ok) {
          const copy = response.clone();
          await caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
  }
});
