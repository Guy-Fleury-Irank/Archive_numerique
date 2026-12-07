(Le "Où on en est")

# Suivi des tâches
- [x] 1. Initialisation du projet (Next.js, Tailwind, Wrangler CLI)
- [x] 2. Création du schéma de base de données (D1) avec SQL
- [x] 3. Mise en place de l'authentification (JWT/D1-native)
- [x] 4. API CRUD pour les Utilisateurs et Rôles (Admin)
- [x] 5. API CRUD pour les Documents (Upload R2, métadonnées D1)
- [x] 6. Interface : Tableau de bord et formulaire d'archivage (2 clics)
- [x] 7. Interface : Moteur de recherche et filtres
- [x] 8. Logique de corbeille (rétention 2 mois)
- [x] 9. Mode PWA (Service Workers pour hors-ligne)

**Statut : 9/9 tâches terminées. L'application est fonctionnelle.**

## Correctifs (revue du 2026-12-04)

- Connexion JWT en HS256 (la signature EdDSA avec une clé texte échouait).
- Le middleware vérifie le jeton, plus seulement la présence du cookie.
- Liste, recherche, tableau de bord et corbeille utilisent la même colonne `est_supprime` et le même périmètre de confidentialité.
- Restauration réelle, purge au bout de 2 mois à l'ouverture de la corbeille, téléchargement du fichier.
- Les écrans envoient les paramètres attendus par l'API.
- Dossier virtuel optionnel à l'archivage.
- Route de test Supabase retirée (elle exposait des e-mails).

Non couvert au 2026-12-04 : écran du journal d'audit, sauvegardes, édition d'un rôle déjà créé.

## Reprise — lire ceci en premier

Dernière mise à jour : 2026-12-07. Branche `master` du dépôt GitHub.

### Déjà poussé

1. `42f8232` — connexion HS256, middleware, confidentialité, corbeille, téléchargement, dossiers, écran et API alignés.
2. `3444aa1` — page Journal (`/audit`) et `GET /api/audit` pour la permission `audit.read`.
3. Édition dans Paramètres : permissions d'un rôle personnalisé (`PATCH /api/roles`) et rôle / activation d'un compte (`PATCH /api/users`). Un rôle système ne change pas de permissions. On ne peut pas désactiver son propre compte.
4. Sauvegardes : `GET` et `POST /api/backups`, page `/backups`. Le statut enregistré est `DEMANDEE`. Aucun fichier n'est exporté.
5. Bouton de déconnexion dans la barre latérale.

### Prochaine étape (commencer ici)

1. Cases à cocher des permissions dans le formulaire « Nouveau rôle » (aujourd'hui elles ne sont disponibles qu'après création, via Modifier).
2. Export réel d'une sauvegarde (fichiers du seau `documents` + lignes). Ne passer le statut à `REUSSIE` qu'une fois le fichier écrit. `chemin` doit alors pointer vers cet export.
3. Le test `tests/schema.test.mjs` attend 33 liens rôle-permission ; le SQL en insère 24. Ne pas élargir la matrice sans décision.

### Ne pas refaire

- Ne pas réécrire l'authentification ni le filtre de confidentialité.
- Ne pas marquer une sauvegarde `REUSSIE` sans fichier.

### Pour lancer

`.env.local` depuis `.env.example`, migration `migrations/0002_supabase_schema.sql`, seau privé `documents`, puis `node scripts/seed-admin.mjs`. L'administrateur gère les comptes et ne voit pas les documents.