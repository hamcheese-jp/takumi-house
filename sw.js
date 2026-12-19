// Offline-capable Service Worker for GitHub Pages / PWA standalone app
// Network-first so updates pushed to GitHub Pages arrive immediately when online,
// with seamless offline cache fallback when offline.
const CACHE_NAME = "takumi-house-v19";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=19",
  "./manifest.json",
  "./js/math.js",
  "./js/audio.js",
  "./js/textures.js",
  "./js/engine.js",
  "./js/blueprints.js?v=19",
  "./js/plan_extras.js?v=19",
  "./js/blueprint_draw.js?v=19",
  "./js/town.js?v=19",
  "./js/events.js",
  "./js/craft.js",
  "./js/ui.js?v=19",
  "./js/game.js?v=19",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for all same-origin app assets so everyone gets the latest update online
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((m) => m || (event.request.mode === "navigate" ? caches.match("./index.html") : undefined))
      )
  );
});
