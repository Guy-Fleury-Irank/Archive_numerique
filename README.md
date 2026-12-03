# Archive numérique — Ambassade du Burundi à Moscou

Application web d'archivage des documents diplomatiques de l'Ambassade du
Burundi à Moscou.

## Fonctionnalités visées

- Archivage d'un document en 2 clics, avec métadonnées (titre, date, type,
  dossier virtuel, confidentialité).
- Consultation publique / confidentielle selon les rôles, gérés dynamiquement
  par un administrateur (table `Roles`, pas d'énumération figée).
- Recherche et filtres sur les métadonnées.
- Corbeille avec rétention de 2 mois.
- Mode PWA pour un usage hors-ligne.

## Stack technique

| Élément | Choix |
| --- | --- |
| Framework | Next.js (App Router) + TypeScript |
| UI | shadcn/ui + Tailwind CSS v4 |
| Hébergement | Cloudflare Workers / Pages |
| Base de données | Cloudflare D1 (SQL préparé) |
| Fichiers | Cloudflare R2 |
| Authentification | Better Auth |

## Démarrage rapide

```powershell
npm.cmd install
npm.cmd run dev
```

L'application est alors disponible sur <http://localhost:3000>.

> Sur Windows, utilisez toujours `npm.cmd` / `npx.cmd` : la politique
> d'exécution PowerShell est restreinte. Le cache npm est stocké localement
> dans `.npm-cache/` (voir `.npmrc`).

## Vérifications

```powershell
npm.cmd run build
node scripts/check-task1.mjs
```

## Documentation

- [`docs/setup.md`](docs/setup.md) — installation, démarrage et configuration
  des identifiants Cloudflare (D1, R2).
- `PROJECT_SPEC.md` — cahier des charges fonctionnel.
- `ARCHITECTURE_RULES.md` — règles d'architecture à ne pas enfreindre.
- `UI_UX_GUIDELINES.mg` — charte graphique et règles d'interface.
- `TASKS_TRACKER.md` — suivi des tâches du projet.

## Structure du dépôt

```
app/               Pages et mise en page (App Router)
components/ui/     Primitives shadcn/ui
docs/              Documentation technique
lib/               Utilitaires partagés
public/            Fichiers statiques
scripts/           Scripts de vérification
wrangler.jsonc     Configuration Cloudflare (D1 + R2)
```
