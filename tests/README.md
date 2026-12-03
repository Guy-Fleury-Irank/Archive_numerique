# Tests QA — Tâches 1 et 2

Suite de tests autonome (aucune dépendance à installer) écrite par le QA pour
contrôler indépendamment le squelette Next.js/shadcn et le schéma D1.

## Fichiers

| Fichier | Objet |
| --- | --- |
| `schema.test.mjs` | Exécute `migrations/0001_init_schema.sql` dans une base `node:sqlite` en mémoire et vérifie tables, contraintes, malléabilité des rôles, corbeille. |
| `securite.test.mjs` | Audit statique : requêtes préparées, secrets, `.gitignore`, cohérence shadcn/ui, charte CSS, UI/UX, français. |

## Lancement

```powershell
# Lanceur natif Node (environnement standard)
node --test tests/
```

### Environnement restreint (bac à sable DSH de ce poste)

Le lanceur de tests de Node exécute chaque fichier dans un processus enfant
avec des tubes (`stdio: "pipe"` + IPC), opération interdite par le bac à sable
Windows de cet environnement (`spawn EPERM`). Dans ce cas, exécuter la suite
dans le processus courant :

```powershell
node --test --test-isolation=none "tests/*.test.mjs"
```

Le résultat est identique (35 tests). Le détail de cette limite figure dans
`docs/qa-report-task1-2.md`, section « Limites d'environnement ».

## Prérequis

- Node.js ≥ 22.5 (module `node:sqlite`), testé avec Node 24.16.0.
- Aucun accès réseau.
