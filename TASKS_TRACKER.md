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
4. Sauvegardes : `POST /api/backups` écrit un ZIP (manifeste + fichiers) dans le seau. Le statut passe à `REUSSIE` seulement après l'upload. Téléchargement : `GET /api/backups/[id]/download`. Plafond 40 Mo de fichiers ; le reste est listé comme omis.
5. Bouton de déconnexion dans la barre latérale.
6. Cases à cocher des permissions à la création d'un rôle.
7. Écran de connexion en deux colonnes, mêmes marges sur Journal et Sauvegardes.

### Prochaine étape (commencer ici)

1. Gestion dédiée des dossiers (renommer, clôturer). Aujourd'hui un dossier se choisit ou se crée seulement à l'archivage.
2. Changer son mot de passe. Le menu Profil est encore désactivé.
3. Tiroir latéral sur téléphone. La barre est prévue pour un écran large.
4. Le test `tests/schema.test.mjs` attend 33 liens rôle-permission ; le SQL en insère 24. Ne pas élargir la matrice sans décision.

### Ne pas refaire

- Ne pas réécrire l'authentification ni le filtre de confidentialité.
- Ne pas marquer une sauvegarde `REUSSIE` sans clé `backups/année/mois/uuid.zip`.

### Pourcentage (2026-12-10)

**88 %** du périmètre de présentation. Pas prêt à faire tester : l'export n'a pas été exécuté contre le Supabase réel, et les dossiers, le mot de passe et le mobile restent ouverts.

### Pour lancer

`.env.local` depuis `.env.example`, migration `migrations/0002_supabase_schema.sql`, seau privé `documents`, puis `node scripts/seed-admin.mjs`. L'administrateur gère les comptes et ne voit pas les documents.