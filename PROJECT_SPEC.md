(Le "Quoi")

C'est le résumé de votre cahier des charges.

Objectif : Application web d'archivage pour l'Ambassade du Burundi à Moscou.

Stack technique : Next.js (App Router), Cloudflare Pages, Cloudflare Workers (API), D1 (Base de données), R2 (Stockage fichiers), Better Auth.

Contraintes : Zéro budget, mode PWA (hors-ligne), UI ultra-simple (non-informaticiens).

Fonctionnalités clés : Archivage 2 clics, dossiers virtuels via métadonnées (pas de dossiers physiques en BD), gestion des rôles dynamiques (admin peut créer des rôles), corbeille 2 mois, accès basé sur Public/Confidentiel.

Modèle de données : Copier-coller le texte de la section IV.5.3 de votre rapport (sans les images). Préciser que Role n'est pas un Enum mais une table liée.