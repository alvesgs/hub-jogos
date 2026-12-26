/**
 * HUB DE JOGOS - SERVICE WORKER (PWA OFFLINE-FIRST)
 * Habilita instalação na tela inicial (Android/iOS/Desktop) e uso 100% offline.
 * - Estratégia Network-First para HTML/CSS/JS (sempre pega a versão mais nova quando online).
 * - Estratégia Cache-First para ícones e imagens estáticas.
 * - Ignora requisições externas (Supabase, PeerJS, fontes) para não interferir no modo Online.
 */

const CACHE_NAME = "hub-jogos-pwa-v7";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css",
  "./css/animations.css",
  "./css/online.css",
  "./js/data.js",
  "./js/supabase.js",
  "./js/filters.js",
  "./js/animations.js",
  "./js/online.js",
  "./js/online-chat.js",
  "./js/online-timer.js",
  "./js/online-voting.js",
  "./js/game.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

const OPTIONAL_ASSETS = [
  "./css/tour.css",
  "./js/tour.js",
  "./og-preview.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      // Assets opcionais (presentes quando outras features estiverem mescladas)
      await Promise.allSettled(
        OPTIONAL_ASSETS.map((url) =>
          fetch(url).then((res) => {
            if (res && res.ok) return cache.put(url, res);
          }).catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-First para ícones e imagens estáticas
  if (url.pathname.includes("/icons/") || url.pathname.endsWith(".png")) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-First com fallback para cache (atualiza rápido online e funciona 100% offline)
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === "navigate") {
          return caches.match("./index.html");
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      })
  );
});
