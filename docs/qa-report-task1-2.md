# Rapport QA — Tâches 1 et 2

**Application :** archivage numérique — Ambassade du Burundi à Moscou
**Auditeur :** `qa` (membre QA/Sécurité, contrôle indépendant « zéro confiance »)
**Date :** 2026-11-16
**Périmètre audité :** Tâche 1 (squelette Next.js + Tailwind + shadcn/ui +
Cloudflare) et Tâche 2 (schéma D1 avec table `roles` dynamique).
**Fichiers produits par le QA :** `tests/schema.test.mjs`,
`tests/securite.test.mjs`, `tests/README.md`, `docs/qa-report-task1-2.md`.
**Aucun fichier de production n'a été modifié** (voir § 9).

---

## 1. Verdict

### `needs_revision`

Les livrables de fond des Tâches 1 et 2 sont **techniquement solides** : le
build de production passe réellement après suppression du cache, le schéma D1
est complet et contraignant, la malléabilité des rôles est démontrée par les
tests, aucune concaténation SQL ni aucun secret n'a été trouvé. La suite QA
(35 tests) passe intégralement.

Le verdict reste **`needs_revision`** à cause d'un écart de gravité **moyenne**
(QA-01) et de cinq écarts faibles :

- **QA-01 (medium)** : le script de contrôle de la Tâche 1
  (`node scripts/check-task1.mjs`) **échoue désormais** (2 contrôles sur 21 en
  échec) parce qu'il exige encore l'absence de fichier `.sql` et du dossier
  `migrations/`, que la Tâche 2 a précisément créés. Ce script est pourtant
  présenté comme un critère de réussite dans `docs/setup.md` (§ 6).
- QA-02 à QA-06 (low) : couleur codée en dur dans la charte, risque de toast
  sombre via `next-themes`, 7 vulnérabilités modérées de dépendances de
  développement, cohérence de la corbeille non contrainte en base, et double
  source de vérité pour la fusion de classes (`cn`).

Aucun de ces écarts ne bloque le démarrage de la Tâche 3 (authentification) ;
ils doivent en revanche être corrigés avant clôture définitive des Tâches 1-2,
QA-01 en priorité.

---

## 2. Environnement et méthode

| Élément | Valeur |
| --- | --- |
| OS / shell | Windows, PowerShell (politique restreinte) |
| Node.js | v24.16.0 |
| npm | 11.13.0 |
| Dépôt Git | **absent** (aucun historique, aucun `git status` possible) |
| Base de test | `node:sqlite` → `DatabaseSync(':memory:')` |
| Réseau | disponible (audit npm exécuté) |

Méthode : aucune affirmation du rapport du développeur n'a été reprise telle
quelle. Le build a été rejoué après **suppression complète de `.next`**, la
migration a été exécutée dans une base neuve avec `enableForeignKeyConstraints:
false` à l'ouverture (pour prouver que c'est bien le `PRAGMA` de la migration
qui active les contraintes), et des tests écrits indépendamment ont été
exécutés.

---

## 3. Tableau des contrôles exécutés

| # | Contrôle | Commande / méthode | Résultat |
| --- | --- | --- | --- |
| 1 | Build de production réel (cache `.next` supprimé) | `Remove-Item -Recurse .next` puis `npm.cmd run build` | **OK** — compilation en 43 s, TypeScript 5,6 s, 2 routes statiques, exit 0 |
| 2 | Lint | `npm.cmd run lint` | **OK** — exit 0, aucune erreur |
| 3 | Script de contrôle Tâche 1 | `node scripts/check-task1.mjs` | **ÉCHEC** — 19/21 OK, 2 échecs (voir QA-01), exit 1 |
| 4 | Validateur du développeur (Tâche 2) | `node scripts/validate-schema.mjs` | **OK** — 34/34, exit 0 |
| 5 | Suite QA — commande standard | `node --test tests/` | **ÉCHEC ENVIRONNEMENTAL** — `spawn EPERM` (voir § 8) |
| 6 | Suite QA — mode sans isolation de processus | `node --test --test-isolation=none "tests/*.test.mjs"` | **OK** — 35/35 tests, exit 0 |
| 7 | Audit des dépendances | `npm.cmd audit --json` | **7 vulnérabilités modérées**, 0 high/critical, toutes en dev (QA-04), exit 1 |
| 8 | `components.json` | Lecture + test `components.json cohérent` | **OK** — `cssVariables: true`, `rsc`, `tsx`, alias `@/components`, `@/lib/utils`, CSS `app/globals.css` existant |
| 9 | Charte graphique en variables CSS | Lecture `app/globals.css` + test dédié | **OK** — 10 variables contrôlées + bloc `@theme inline` (une réserve : QA-02) |
| 10 | `.npmrc` (cache local) | Lecture + test | **OK** — `cache=.npm-cache`, `audit=false`, `fund=false` |
| 11 | `.gitignore` (artefacts locaux) | Lecture + test | **OK** — `.venv/`, `.npm-cache/`, `.tmp/`, `.pip-cache/`, `.next/`, `node_modules`, `.wrangler/`, `.env*` |
| 12 | Wrangler (bindings D1/R2) | Lecture `wrangler.jsonc` + test UUID factice | **OK** — `DB`, `BUCKET`, `database_id` entièrement à zéro (aucun identifiant réel) |
| 13 | Secrets en dur | Test statique multi-motifs (AWS, GitHub, clés privées, affectations) | **OK** — aucune occurrence ; aucun fichier `.env*` réel |
| 14 | Requêtes préparées | Test statique sur `app/`, `lib/`, `components/`, `scripts/`, `migrations/` | **OK** — aucune concaténation/interpolation SQL ; seules exécutions directes : `db.exec(sqlMigration)` (fichier statique) |
| 15 | Absence de code à risque XSS | Recherche `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function` | **OK** — aucune occurrence |
| 16 | Primitives shadcn/ui (8) | Test de présence + export | **OK** — button, card, input, table, badge, alert-dialog, dropdown-menu, sonner |
| 17 | Absence de dark mode / FAB | Tests statiques | **OK** — pas de `prefers-color-scheme: dark`, pas de classe `.dark` appliquée, pas de FAB (réserve : QA-03) |
| 18 | Commentaires en français | Test statique app/lib/next.config | **OK** |
| 19 | Aucun fichier de production modifié par le QA | Contrôle des dates de modification | **OK** — seuls `tests/` et `docs/qa-report-task1-2.md` sont postérieurs au début de l'audit |

Détail du build propre (sortie réelle) :

```text
▲ Next.js 16.4.6 (Turbopack)
✓ Running next.config.ts took 138ms
  Creating an optimized production build ...
✓ Compiled successfully in 43s
  Running TypeScript ...
  Finished TypeScript in 5.6s ...
Route (app)
┌ ○ /
└ ○ /_not-found
```

---

## 4. Vérification du schéma D1 (Tâche 2)

`tests/schema.test.mjs` — 20 tests, tous verts. La migration est lue depuis
`migrations/0001_init_schema.sql` (le fichier réellement livré), exécutée dans
une base **neuve** créée avec `enableForeignKeyConstraints: false`.

| Catégorie | Vérifications | Résultat |
| --- | --- | --- |
| Chargement | migration exécutée intégralement ; 8 tables (`roles`, `permissions`, `role_permissions`, `utilisateurs`, `dossiers`, `documents`, `journal_audit`, `sauvegardes`) et aucune table parasite ; 14 index nommés présents ; aucune transaction `BEGIN/COMMIT` | OK |
| Clés étrangères | `PRAGMA foreign_keys` = 1 **après** la migration alors qu'il valait 0 à l'ouverture → le `PRAGMA foreign_keys = ON` de la ligne 24 est bien effectif | OK |
| Données initiales | 6 rôles système exacts ; 11 permissions ; 33 associations ; ADMINISTRATEUR = 11 permissions | OK |
| Malléabilité | insertion du rôle `ARCHIVISTE_TEST` (`est_systeme = 0`), attribution d'une permission, création d'un utilisateur rattaché, jointure utilisateur→rôle vérifiée ; un nom de rôle libre (« Chargé de mission (essai) ») est accepté (aucun `CHECK IN (...)`) | OK |
| Intégrité des rôles | suppression d'un rôle attribué → `FOREIGN KEY constraint failed` (RESTRICT) ; suppression après suppression du compte → OK ; `ON DELETE CASCADE` nettoie `role_permissions` | OK |
| CHECK métier | `type_document` (`AUDIO` refusé, PDF/WORD/EXCEL/IMAGE acceptés) ; `niveau_confidentialite` (`TOP_SECRET` refusé, 3 valeurs acceptées) ; `dossiers.statut` (`ARCHIVE` refusé, EN_COURS/CLOS acceptés) ; `taille < 0`, `est_supprime = 2`, `roles.actif = 2` refusés | OK |
| Dossiers | document `dossier_id = NULL` accepté ; `dossier_id = 999999` refusé (`FOREIGN KEY constraint failed`) ; suppression d'un dossier → document conservé et `dossier_id` remis à `NULL` | OK |
| Emails | doublon exact refusé ; doublon insensible à la casse (`DOUBLON@AMBASSADE.BI` vs `doublon@ambassade.bi`) refusé | OK |
| Corbeille | passage en corbeille (`est_supprime = 1`, `date_suppression`, `date_suppression_definitive` à +2 mois, purge > mise à la corbeille) ; sortie de la liste active ; restauration (`est_supprime = 0`, deux dates à `NULL`) ; sélection de purge sur date échue puis suppression physique | OK |
| Injection | un nom de rôle hostile `ROLE'); DROP TABLE roles; --` est stocké littéralement (liaison de paramètres) et la table `roles` survit | OK |

**Conclusion schéma :** le modèle est conforme, les contraintes sont réellement
effectives (pas seulement déclarées), et l'exigence centrale — rôle dynamique
créable sans migration — est prouvée. Réserve de cohérence : QA-05.

---

## 5. Audit de sécurité

| Point | Constat | Statut |
| --- | --- | --- |
| Requêtes préparées | Aucun SQL dans `app/` ni `lib/` à ce stade. `scripts/validate-schema.mjs` n'utilise que `.prepare(...).run/get/all` avec paramètres liés ; les seules requêtes « dynamiques » sont des noms de tables passés en paramètre (`pragma_*`). Aucune concaténation ni interpolation dans `prepare`/`exec`. | OK |
| Exécution SQL directe | Une seule : `db.exec(sqlMigration)` dans `scripts/validate-schema.mjs:48`, sur le contenu d'un fichier SQL statique — acceptable. | OK |
| Secrets en dur | Aucun motif de clé (AWS `AKIA…`, GitHub `ghp_…`, clé privée PEM, `api_key = "..."`, `password = "..."`). Seules occurrences du mot « secret » : la regex de contrôle de `check-task1.mjs` et un libellé de permission. | OK |
| Fichiers d'environnement | Aucun `.env`, `.env.local`, `.pem`, `.key` ; `.gitignore` bloque `.env*` (sauf `.env.example`). | OK |
| Identifiants Cloudflare | `wrangler.jsonc` ne contient qu'un UUID factice `00000000-…` ; aucun ID réel. | OK |
| Données sensibles dans le dépôt | Aucune donnée personnelle, aucun mot de passe en clair ; `utilisateurs.mot_de_passe` documenté comme empreinte. | OK |
| XSS / code dynamique | Aucun `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`. | OK |
| Surface de dépendances | `npm.cmd audit` (réseau disponible) : **7 vulnérabilités modérées, 0 high, 0 critical**, toutes des dépendances **de développement** de la chaîne `@typescript-eslint` (via `minimatch`, avis GHSA-g3hv-75wg-m249, DoS). Correctif disponible. Aucune vulnérabilité en production. | Réserve QA-04 |
| Secrets et CI | Aucun secret versionné ; `.gitignore` couvre `.wrangler/` (cache local pouvant contenir des jetons). | OK |
| Authentification / autorisation | Hors périmètre des Tâches 1-2 (Better Auth prévu plus tard) ; le modèle `roles`/`permissions` est prêt à le porter. | N/A |

---

## 6. UI/UX — comparaison à `UI_UX_GUIDELINES.mg`

| Exigence | Constat | Statut |
| --- | --- | --- |
| shadcn/ui exclusivement | 8 primitives shadcn installées ; `app/page.tsx` n'utilise que `Badge`, `Button`, `Card` ; aucun `<button>` brut. | OK |
| Tailwind uniquement | Aucune feuille de style tierce ; `globals.css` = Tailwind v4 + variables. | OK |
| Couleurs en variables CSS | Palette complète en `:root` + exposition `@theme inline`. **Exception** : `app/globals.css:144` code `text-slate-900` en dur au lieu de `text-foreground` (QA-02). | Réserve QA-02 |
| Typographie Geist / Inter | Geist + Geist Mono via `next/font`, variables `--font-geist-*`. | OK |
| Palette (bleu profond, slate-50, slate-900, emerald, amber) | Conforme (`hsl(220 70% 50%)`, `hsl(210 40% 98%)`, `hsl(222 47% 11%)`, `hsl(160 84% 30%)`, `hsl(32 95% 40%)`). | OK |
| Cartes `shadow-sm` | `Card` de `app/page.tsx` : `shadow-sm`, pas de dégradé. | OK |
| Contenu `max-w-7xl`, `px-4 sm:px-6 lg:px-8`, `gap-6` | Respecté dans `app/page.tsx:38,53`. | OK |
| Sidebar / header / breadcrumbs | Écrans métier non encore développés (tâches ultérieures) — non applicable à ce stade. | N/A |
| Pas de dark mode | Aucune media query sombre, classe `.dark` jamais appliquée ; la variante `@custom-variant dark` neutralise les classes shadcn. **Réserve** : `components/ui/sonner.tsx:8` laisse le thème à `"system"` (QA-03). | Réserve QA-03 |
| Pas de FAB | Aucune classe `fixed … bottom-… right-…` dans `app/`/`components/`. | OK |
| Accessibilité | Icônes décoratives `aria-hidden`, boutons avec libellé texte, focus rings shadcn. Pas de test automatisé de contraste ; palette conforme aux valeurs imposées par les guidelines. | OK (visuel non instrumenté) |
| Feedback / AlertDialog | Composants `sonner` et `alert-dialog` installés mais pas encore branchés (écrans à venir). | N/A |

---

## 7. Architecture — comparaison à `ARCHITECTURE_RULES.md`

| Règle | Constat | Statut |
| --- | --- | --- |
| Requêtes SQL préparées | Voir § 5 : aucune concaténation ; scripts paramétrés. | OK |
| Fichiers dans R2, pas en base | `documents.chemin_fichier` = clé d'objet R2 ; binding `BUCKET` déclaré ; `docs/schema.md` le documente. Aucun BLOB dans le schéma. | OK |
| Modularité | `components/ui/` séparés, `lib/utils.ts` centralise `cn`, `migrations/` et `scripts/` séparés. Toutes les primitives importent toutefois `cn` directement depuis le paquet `cn` : `lib/utils.ts` n'est plus utilisé (constat, pas bloquant). | OK |
| Commentaires en français | `app/`, `lib/`, `scripts/`, `migrations/`, `next.config.ts`, `wrangler.jsonc` commentés en français. Les primitives `components/ui/*` (générées par shadcn) n'ont pas de commentaires : toléré car code tiers généré. | OK |

---

## 8. Limites d'environnement

1. **`node --test tests/` échoue dans le bac à sable DSH de ce poste** avec
   `Error: spawn EPERM` (`node:internal/test_runner/runner`). Le lanceur Node
   exécute chaque fichier dans un processus enfant avec tubes et IPC, or le
   bac à sable Windows interdit l'ouverture de tubes nommés (même restriction
   que celle qui impose `npm.cmd`, `useTypeScriptCli: false`, etc.). Ce n'est
   **pas** un défaut des tests : la suite s'exécute intégralement avec
   `node --test --test-isolation=none "tests/*.test.mjs"` (35/35, exit 0), et
   `node --test tests/` fonctionnera sur un poste non confiné. La commande de
   contournement est documentée dans `tests/README.md`.
2. **Aucun dépôt Git** : impossible de produire un `git diff` ou de prouver
   l'absence de modification par diff. Le contrôle § 9 s'appuie sur les dates
   de modification et sur la connaissance exacte des fichiers écrits par le QA.
3. Le rendu visuel (contraste réel, responsive) n'a pas été instrumenté
   (pas de navigateur) ; l'évaluation UI/UX est statique, sur le code et la
   palette imposée.

---

## 9. Fichiers écrits par le QA / absence de modification de production

| Fichier | Nature |
| --- | --- |
| `tests/schema.test.mjs` | Nouveau (tests schéma) |
| `tests/securite.test.mjs` | Nouveau (tests sécurité/UI/archi) |
| `tests/README.md` | Nouveau (mode d'emploi) |
| `docs/qa-report-task1-2.md` | Nouveau (ce rapport) |

Contrôle des dates de modification après le début de l'audit : **aucun fichier**
de `app/`, `components/`, `lib/`, `migrations/`, `scripts/` n'a été modifié
(seul `lib/utils.ts` porte 11:45:21, antérieur au démarrage de l'audit à
11:45:49). Le dossier `.next/` a été supprimé puis régénéré uniquement pour
prouver que le build ne provenait pas du cache : c'est un artefact de build,
pas un fichier de production.

---

## 10. Findings

| ID | Gravité | Fichier / ligne | Problème | Correction attendue |
| --- | --- | --- | --- | --- |
| **QA-01** | **medium** | `scripts/check-task1.mjs:216-223` (et `docs/setup.md:135-142`) | Le script de contrôle de la Tâche 1 exige « aucun fichier `.sql` » et « dossier `migrations/` absent ». Depuis la Tâche 2, `migrations/0001_init_schema.sql` existe : le script échoue (2/21, exit 1) alors que `docs/setup.md` § 6 le présente, avec le build, comme condition de réussite. La vérification de la Tâche 1 n'est donc plus verte. | Supprimer ces deux contrôles devenus obsolètes ou les conditionner à un périmètre « Tâche 1 » explicite (par ex. liste blanche de fichiers), puis mettre à jour `docs/setup.md` § 6 pour refléter l'existence de `migrations/`. Rejouer `node scripts/check-task1.mjs` → exit 0. |
| **QA-02** | low | `app/globals.css:144` | La règle `h1..h4 { @apply … text-slate-900; }` code une couleur en dur au lieu d'utiliser la variable de charte. La guideline impose « Use CSS variables for colors » ; `--foreground` vaut déjà `slate-900`, la valeur est dupliquée. | Remplacer `text-slate-900` par `text-foreground` (ou supprimer la règle, `body` applique déjà `text-foreground`). |
| **QA-03** | low | `components/ui/sonner.tsx:7-13` | Le `Toaster` lit `theme` via `next-themes` et retombe sur `"system"` en l'absence de `ThemeProvider`. Sur un poste en thème sombre, les toasts pourraient s'afficher en sombre alors que les guidelines interdisent le dark mode. (Le composant n'est pas encore monté dans `app/layout.tsx`, le risque est latent.) | Forcer `theme="light"` sur `Sonner` (ou monter un `ThemeProvider` avec `forcedTheme="light"`), et supprimer la dépendance `next-themes` si elle devient inutile. |
| **QA-04** | low | `package.json:31` / `package-lock.json` | `npm.cmd audit` remonte 7 vulnérabilités modérées (chaîne `@typescript-eslint` → `minimatch`, GHSA-g3hv-75wg-m249, DoS), toutes en dépendances de développement, 0 high/critical, correctif disponible. `npm audit` sort en code 1. | Exécuter `npm.cmd audit fix` (ou monter `eslint-config-next`/`typescript-eslint`), puis rejouer `npm.cmd audit` et `npm.cmd run build`. |
| **QA-05** | low | `migrations/0001_init_schema.sql:151-154` | Les colonnes de corbeille ne sont pas cohérentes par construction : la base accepte `est_supprime = 1` avec `date_suppression`/`date_suppression_definitive` à `NULL` (et inversement). La règle « 2 mois » n'est portée que par l'application, ce qui peut produire des lignes incohérentes si un code oublie une colonne. | Ajouter une contrainte de table dans la migration : `CHECK ((est_supprime = 0 AND date_suppression IS NULL AND date_suppression_definitive IS NULL) OR (est_supprime = 1 AND date_suppression IS NOT NULL AND date_suppression_definitive IS NOT NULL))` — ou un trigger équivalent — et couvrir le cas par un test. |
| **QA-06** | low | `components/ui/{button,card,input,badge,table,alert-dialog,dropdown-menu}.tsx` | Toutes les primitives importent `cn` directement depuis le paquet `cn` ; `lib/utils.ts` (alias `@/lib/utils` déclaré dans `components.json`) n'est utilisé nulle part. Code mort et double source de vérité pour la fusion de classes. | Faire importer `cn` depuis `@/lib/utils` dans les primitives (ou supprimer `lib/utils.ts` et l'alias s'il est décidé de s'appuyer directement sur le paquet `cn`). |

### Observations (hors findings)

- La variante `@custom-variant dark` est conservée pour neutraliser les classes
  `dark:` générées par shadcn ; elle n'est jamais appliquée. Acceptable, mais à
  surveiller lors de l'ajout d'écrans.
- L'intégration Better Auth (tâche ultérieure) devra être confrontée au modèle
  `utilisateurs` existant : Better Auth gère généralement ses propres tables
  (`user`, `session`, `account`, `verification`). Décision d'architecture à
  documenter avant la Tâche 3.
- Les écrans métier (dashboard, archives, recherche, corbeille), la PWA et le
  branchement `Toaster`/`AlertDialog` ne relèvent pas des Tâches 1-2.
- `npm.cmd audit` a fonctionné : le réseau était disponible, aucune
  justification d'indisponibilité n'est nécessaire.

---

## 11. Synthèse

| Axe | Résultat |
| --- | --- |
| Build / lint | OK (build propre 43 s, TypeScript OK, ESLint OK) |
| Schéma D1 | OK (35 tests QA, 20 sur le schéma ; contraintes effectives, rôles malléables) |
| Sécurité | OK (aucune concaténation SQL, aucun secret, aucune donnée sensible, UUID factice) ; réserve dépendances dev (QA-04) |
| UI/UX | Conforme dans l'ensemble ; 2 écarts faibles (QA-02, QA-03) |
| Architecture | Conforme ; 1 écart faible de modularité (QA-06) |
| Vérification Tâche 1 | **Échec** du script `check-task1.mjs` (QA-01, medium) |

**Verdict final : `needs_revision`** — corriger QA-01 (medium) et, dans le même
lot, QA-02 à QA-06 (low), puis rejouer :

```powershell
npm.cmd run build
node scripts/check-task1.mjs
node scripts/validate-schema.mjs
node --test --test-isolation=none "tests/*.test.mjs"
```

La suite QA est prête à être rejouée telle quelle après correction ; aucune
modification de `tests/` ne sera nécessaire si seuls les points ci-dessus sont
corrigés.
