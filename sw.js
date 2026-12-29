/**
 * HUB DE JOGOS - SERVICE WORKER (PWA OFFLINE-FIRST v12)
 * Habilita instalação na tela inicial (Android/iOS/Desktop) e uso 100% offline.
 * - Network-First com timeout de 2,5s para HTML/CSS/JS (rápido em 4G fraco).
 * - Cache-First para ícones, imagens e JSONs versionados de temas em data/.
 * - Pré-cacheia os 16 temas em segundo plano para funcionar totalmente offline.
 * - Ignora requisições externas (Supabase, PeerJS, fontes) para não interferir no Online.
 */

const CACHE_NAME = "hub-jogos-pwa-v12";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/style.css?v=12",
  "./css/animations.css?v=12",
  "./css/tour.css?v=12",
  "./css/online.css?v=12",
  "./js/data.js?v=12",
  "./js/qr.js?v=12",
  "./js/ui-modal.js?v=12",
  "./js/supabase.js?v=12",
  "./js/filters.js?v=12",
  "./js/animations.js?v=12",
  "./js/online.js?v=12",
  "./js/online-chat.js?v=12",
  "./js/online-timer.js?v=12",
  "./js/online-voting.js?v=12",
  "./js/game-online-ui.js?v=12",
  "./js/game-round.js?v=12",
  "./js/tour.js?v=12",
  "./js/game.js?v=12",
  "./data/modes.json?v=12",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

const THEME_SLUGS = [
  "super-heroi",
  "famosos",
  "comida",
  "objeto",
  "lugar",
  "animal",
  "profissao",
  "jogos-games",
  "filmes-series",
  "animes-desenhos",
  "esportes",
  "mitologia-lendas",
  "musica-ritmos",
  "marcas-empresas",
  "paises-culturas",
  "personagens-biblicos"
];

const OPTIONAL_ASSETS = [
  "./og-preview.png",
  ...THEME_SLUGS.map((s) => `./data/themes/${s}.json?v=12`)
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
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

  // Cache-First para ícones, imagens estáticas e pacotes JSON de temas (versionados com ?v=12)
  if (url.pathname.includes("/icons/") || url.pathname.endsWith(".png") || url.pathname.startsWith("/data/") || url.pathname.includes("/data/")) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => caches.match(req, { ignoreSearch: true }));
      })
    );
    return;
  }

  // Network-First com fallback para cache em 2,5s (rápido em 4G fraco e sempre atualiza por trás)
  const rede = fetch(req).then((res) => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
    }
    return res;
  });

  const cacheSeDemorar = new Promise((resolve) => {
    setTimeout(() => {
      caches.match(req).then((c) => {
        if (c) resolve(c);
      });
    }, 2500);
  });

  event.respondWith(
    Promise.race([rede, cacheSeDemorar]).catch(async () => {
      const cached = (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }));
      if (cached) return cached;
      if (req.mode === "navigate") {
        return caches.match("./index.html");
      }
      return new Response("Offline", { status: 503, statusText: "Offline" });
    })
  );
});
