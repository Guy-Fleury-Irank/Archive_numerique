/**
 * Enregistrement du service worker PWA.
 *
 * À appeler une fois au montage de l'application.
 * Le service worker se charge de la mise en cache des pages pour le mode hors-ligne.
 */

"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((registration) => {
            console.log("[PWA] Service Worker enregistre :", registration.scope);
          })
          .catch((error) => {
            console.error("[PWA] Erreur enregistrement SW :", error);
          });
      });
    }
  }, []);

  return null;
}