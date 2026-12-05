# Mise en place du projet (Tâche 1)

Ce document décrit l'installation et le démarrage de l'application d'archivage
de l'Ambassade du Burundi à Moscou, ainsi que la configuration des services
Cloudflare (D1 et R2).

## 1. Prérequis

- **Node.js 20 ou plus récent** (le projet a été initialisé avec Node 24).
- **npm** fourni avec Node.js.
- Un compte Cloudflare (offre gratuite suffisante) pour D1 et R2.
- Sur Windows, la politique d'exécution PowerShell est restreinte : utilisez
  toujours `npm.cmd` et `npx.cmd` (les raccourcis `npm` / `npx` échouent).

## 2. Rôle du fichier `.npmrc`

Le fichier `.npmrc` à la racine contient :

```ini
cache=.npm-cache
audit=false
fund=false
```

- `cache=.npm-cache` force npm à stocker son cache **dans le dossier du
  projet**. C'est indispensable dans notre environnement de développement :
  l'écriture hors du dossier de travail est interdite et npm échouerait avec
  une erreur `EPERM`.
- `audit` et `fund` sont désactivés pour accélérer les installations et éviter
  des appels réseau inutiles.

Ce dossier `.npm-cache/` ne doit jamais être versionné (il figure dans
`.gitignore`).

## 3. Installation et démarrage

```powershell
# Installer les dépendances (une seule fois, ou après modification de package.json)
npm.cmd install

# Lancer le serveur de développement sur http://localhost:3000
npm.cmd run dev

# Construire la version de production (vérifie que le projet compile)
npm.cmd run build

# Lancer la version de production construite
npm.cmd run start

# Vérifier le code (ESLint)
npm.cmd run lint

# Vérifier que la Tâche 1 est complète (script de contrôle)
node scripts/check-task1.mjs
```

### Ajouter un composant shadcn/ui

```powershell
npx.cmd shadcn@latest add <nom-du-composant>
```

Les primitives déjà installées : `button`, `card`, `input`, `table`, `badge`,
`alert-dialog`, `dropdown-menu`, `sonner`. La configuration se trouve dans
`components.json` et la charte (couleurs, arrondis, police) dans
`app/globals.css`, sous forme de variables CSS.

## 4. Configuration

### 4.0 Exécution actuelle : Supabase

L'application lit et écrit dans **Supabase** (Postgres + Storage), pas dans
les bindings Cloudflare. Créer un projet Supabase, exécuter
`migrations/0002_supabase_schema.sql` dans l'éditeur SQL, créer un seau privé
nommé `documents`, puis renseigner `.env.local` :

- `SUPABASE_URL`
- `SUPABASE_KEY` (clé `service_role`, serveur uniquement)
- `JWT_SECRET` (au moins 32 caractères, différent de la valeur de développement)

Le premier administrateur se crée avec `node scripts/seed-admin.mjs`
(variables `ADMIN_EMAIL` et `ADMIN_PASSWORD`). Voir le README.

## 4bis. Configuration Cloudflare (D1 et R2), exemple non utilisé au runtime

Le fichier `wrangler.jsonc` contient un squelette de configuration avec deux
bindings d'exemple. L'application n'en a pas besoin pour démarrer. Ils
documentent un déploiement Cloudflare possible plus tard.

- `DB` : base de données Cloudflare D1 (métadonnées des documents) ;
- `BUCKET` : bucket Cloudflare R2 (fichiers binaires).

Les valeurs présentes dans le dépôt sont des **exemples** : aucun identifiant
réel n'est versionné.

### 4.1 Créer et relier la base D1

```powershell
# Se connecter à Cloudflare (ouvre le navigateur)
npx.cmd wrangler login

# Créer la base D1
npx.cmd wrangler d1 create archive-numerique
```

La commande affiche un bloc de configuration contenant un `database_id`.
Recopiez cet identifiant dans `wrangler.jsonc`, à la place de la valeur d'exemple :

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "archive-numerique",
    "database_id": "<votre database_id Cloudflare>"
  }
]
```

### 4.2 Créer et relier le bucket R2

```powershell
npx.cmd wrangler r2 bucket create archive-numerique-fichiers
```

Puis remplacez `bucket_name` par le nom réel choisi :

```jsonc
"r2_buckets": [
  {
    "binding": "BUCKET",
    "bucket_name": "archive-numerique-fichiers"
  }
]
```

### 4.3 Secrets et variables d'environnement

- Les secrets (par exemple le secret de Better Auth) se créent avec
  `npx.cmd wrangler secret put <NOM_DU_SECRET>` et ne sont **jamais** écrits
  dans le dépôt.
- En local, utilisez un fichier `.env.local` (ignoré par Git, voir
  `.gitignore`) et documentez les clés attendues dans `.env.example`.

## 5. Rappel des règles du projet

- Code et commentaires en **français**.
- Toute requête SQL doit être **préparée** (aucune concaténation de chaînes).
- Les fichiers sont stockés dans **R2**, jamais dans la base de données.
- L'interface utilise **exclusivement** shadcn/ui + Tailwind CSS.
- Pas de mode sombre, pas de bouton flottant (FAB), pas de dégradés lourds.

## 6. Vérification finale

```powershell
npm.cmd run build
node scripts/check-task1.mjs
```

Les deux commandes doivent réussir pour considérer la Tâche 1 comme terminée.
