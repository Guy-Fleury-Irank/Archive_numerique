/**
 * Service Worker — Mode PWA hors-ligne.
 *
 * Met en cache les pages de l'application pour un fonctionnement hors-ligne.
 * La stratégie : Network-first pour les pages, Cache-first pour les assets statiques.
 *
 * Fonctionnalités :
 *   - Cache des pages principales (dashboard, archives, search, trash, settings)
 *   - Mise en cache des fonts et assets Next.js
 *   - Sync des données quand la connexion revient
 */

// Nom de la version du cache (à incrémenter lors des mises à jour)
const CACHE_NAME = "archive-ambassade-v1";
const NETWORK_FIRST_CACHES = ["pages"];
const CACHE_FIRST_CACHES = ["assets", "fonts"];

// Pages à mettre en cache pour le fonctionnement hors-ligne
const PAGES_TO_CACHE = [
  "/dashboard",
  "/archives",
  "/search",
  "/upload",
  "/trash",
  "/settings",
];

// ============================================================================
// Installation — mettre en cache les pages principales
// ============================================================================

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PAGES_TO_CACHE);
    })
  );
  // Activer immédiatement le service worker
  self.skipWaiting();
});

// ============================================================================
// Activation — nettoyer les anciens caches
// ============================================================================

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  // Prendre le contrôle des pages immédiatement
  self.clients.claim();
});

// ============================================================================
// Fetch — stratégie Network-first pour les pages, Cache-first pour les assets
// ============================================================================

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignorer les requêtes hors-ligne pour les fichiers statiques non essentiels
  if (request.method !== "GET") return;

  // Pages de l'application → Network-first
  if (url.pathname.startsWith("/dashboard") ||
      url.pathname.startsWith("/archives") ||
      url.pathname.startsWith("/search") ||
      url.pathname.startsWith("/upload") ||
      url.pathname.startsWith("/trash") ||
      url.pathname.startsWith("/settings") ||
      url.pathname === "/") {
    event.respondWith(networkFirst(event));
    return;
  }

  // Assets statiques (JS, CSS, images, fonts) → Cache-first
  if (url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|woff2|woff|ttf|eot)$/)) {
    event.respondWith(cacheFirst(event));
    return;
  }

  // API requests → Network-only (pas de cache)
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(request));
    return;
  }

  // Par défaut : Network-first
  event.respondWith(networkFirst(event));
});

// ============================================================================
// Stratégie Network-first
// ============================================================================

async function networkFirst(event) {
  try {
    const response = await fetch(event.request);
    // Mettre en cache la réponse si succès
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(event.request, response.clone());
    }
    return response;
  } catch {
    // Si le réseau échoue, servir depuis le cache
    const cached = await caches.match(event.request);
    if (cached) return cached;

    // Si rien en cache, renvoyer une page hors-ligne
    return new Response(
      "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Hors-ligne</title>" +
      "<style>body{font-family:sans-serif;display:flex;align-items:center;justify-content:center;" +
      "min-height:100vh;margin:0;background:#f8fafc;color:#334155;text-align:center;padding:2rem}" +
      "</style></head><body><div><h1>Vous êtes hors-ligne</h1>" +
      "<p>Vérifiez votre connexion réseau et réessayez.</p></div></body></html>",
      {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  }
}

// ============================================================================
// Stratégie Cache-first
// ============================================================================

async function cacheFirst(event) {
  const cached = await caches.match(event.request);
  if (cached) return cached;

  try {
    const response = await fetch(event.request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(event.request, response.clone());
    }
    return response;
  } catch {
    // Retourner une réponse par défaut si non disponible
    return new Response("", { status: 404 });
  }
}

// ============================================================================
// Background Sync — synchroniser les actions hors-ligne
// ============================================================================

self.addEventListener("sync", (event) => {
  if (event.tag === "sync-documents") {
    event.waitUntil(syncDocuments());
  }
});

async function syncDocuments() {
  // Ici, on pourrait synchroniser des documents préparés hors-ligne
  // avec le serveur quand la connexion revient.
  // Pour l'instant, c'est une skeleton pour les futures fonctionnalités.
  console.log("[SW] Background sync: documents");
}
