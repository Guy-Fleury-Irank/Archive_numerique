# Schéma de la base de données (D1)

Ce document décrit le schéma créé par [`migrations/0001_init_schema.sql`](../migrations/0001_init_schema.sql)
et explique les décisions de modélisation prises par rapport à la section IV.5.3
du rapport de stage.

## 1. Décision d'architecture : Role = table dynamique, pas ENUM

Le rapport modélise le rôle comme une **énumération** figée
(`AMBASSADEUR`, `ATTACHE`, `CONSEILLER`, `SECRETAIRE`,
`SECRETAIRE_INTERPRETE`, `ADMINISTRATEUR`). Le cahier des charges impose au
contraire que **l'administrateur puisse créer des rôles** sans intervention
technique. Une énumération (ou un `CHECK (role IN (...))`) obligerait à modifier
le schéma et à redéployer l'application à chaque nouveau rôle : c'est
incompatible avec l'objectif.

Le schéma retient donc :

- une table **`roles`** dont la liste des noms n'est contrainte par aucun `CHECK` ;
- une table **`permissions`** qui catalogue les actions autorisées ;
- une table d'association **`role_permissions`** qui relie les deux ;
- une clé étrangère **`utilisateurs.role_id → roles(id)`**.

Sans le modèle de permissions, la malléabilité serait cosmétique : un rôle
nouveau ne donnerait accès à rien et il faudrait coder les droits en dur dans
l'application. Ici, créer un rôle consiste à insérer une ligne dans `roles` puis
à lui attribuer des lignes de `permissions` — aucune migration n'est nécessaire.

Le champ `est_systeme` distingue les 6 rôles livrés avec l'application
(non supprimables par l'interface) des rôles créés par l'Ambassade. Le champ
`actif` permet de désactiver un rôle sans casser les comptes qui le portent.

Les autres valeurs fermées du rapport restent, elles, contrôlées par `CHECK` :
le type de document, le niveau de confidentialité et le statut de dossier sont
des propriétés stables du métier, pas des données de paramétrage.

## 2. Conventions générales

| Convention | Choix appliqué |
| --- | --- |
| Cible | SQLite / Cloudflare D1 |
| Clés primaires | `INTEGER PRIMARY KEY AUTOINCREMENT` |
| Horodatages | `TEXT` ISO-8601 (`datetime('now')`), en UTC |
| Nommage | `snake_case`, tables au pluriel |
| Transactions | aucune (`BEGIN`/`COMMIT` interdits dans les migrations D1) |
| Clés étrangères | `PRAGMA foreign_keys = ON;` en tête de migration |
| Suppression | logique pour les documents (corbeille), `ON DELETE` explicite ailleurs |

## 3. Tables

### 3.1 `roles`

Table dynamique des rôles (voir section 1).

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `nom` | TEXT | NOT NULL, UNIQUE |
| `description` | TEXT | NULL |
| `est_systeme` | INTEGER | NOT NULL, DEFAULT 0, CHECK IN (0,1) |
| `actif` | INTEGER | NOT NULL, DEFAULT 1, CHECK IN (0,1) |
| `date_creation` | TEXT | NOT NULL, DEFAULT `datetime('now')` |
| `date_maj` | TEXT | NOT NULL, DEFAULT `datetime('now')` (mise à jour applicative) |

Index : `idx_roles_actif (actif)`.

### 3.2 `permissions`

Catalogue des actions autorisées.

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `code` | TEXT | NOT NULL, UNIQUE (ex. `documents.upload`) |
| `libelle` | TEXT | NOT NULL (libellé affiché en français) |
| `categorie` | TEXT | NOT NULL (regroupement d'écran) |
| `date_creation` | TEXT | NOT NULL, DEFAULT `datetime('now')` |

Index : `idx_permissions_categorie (categorie)`.

### 3.3 `role_permissions`

Association N-N entre rôles et permissions.

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `role_id` | INTEGER | NOT NULL, FK → `roles(id)` ON DELETE CASCADE |
| `permission_id` | INTEGER | NOT NULL, FK → `permissions(id)` ON DELETE CASCADE |

Clé primaire composite `(role_id, permission_id)` : une permission ne peut être
attribuée deux fois au même rôle.

Index : `idx_role_permissions_permission (permission_id)` (la clé primaire
couvre déjà les recherches par `role_id`).

### 3.4 `utilisateurs`

Comptes des agents de l'Ambassade.

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `nom` | TEXT | NOT NULL |
| `prenom` | TEXT | NOT NULL |
| `email` | TEXT | NOT NULL, `COLLATE NOCASE`, UNIQUE |
| `mot_de_passe` | TEXT | NOT NULL — **empreinte** (hash), jamais le mot de passe en clair |
| `role_id` | INTEGER | NOT NULL, FK → `roles(id)` ON DELETE RESTRICT |
| `actif` | INTEGER | NOT NULL, DEFAULT 1, CHECK IN (0,1) |
| `date_creation` | TEXT | NOT NULL, DEFAULT `datetime('now')` |
| `date_maj` | TEXT | NOT NULL, DEFAULT `datetime('now')` |

- `COLLATE NOCASE` + `UNIQUE` : `Alice@Ambassade.bi` et `alice@ambassade.bi`
  sont considérés comme le même email. L'index unique généré par la contrainte
  hérite du classement `NOCASE`.
- `ON DELETE RESTRICT` : un rôle encore attribué ne peut pas être supprimé, ce
  qui évite de laisser des comptes sans rôle.

### 3.5 `dossiers`

Dossiers **virtuels** : le regroupement des documents est purement logique
(aucun dossier physique, aucune hiérarchie de fichiers).

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `nom` | TEXT | NOT NULL |
| `description` | TEXT | NULL |
| `date_creation` | TEXT | NOT NULL, DEFAULT `datetime('now')` |
| `statut` | TEXT | NOT NULL, DEFAULT `'EN_COURS'`, CHECK IN (`EN_COURS`, `CLOS`) |
| `cree_par` | INTEGER | NULL, FK → `utilisateurs(id)` ON DELETE SET NULL |

Index : `idx_dossiers_statut (statut)`.

### 3.6 `documents`

Métadonnées des documents archivés. Le fichier binaire reste dans **R2** ;
`chemin_fichier` contient la clé de l'objet.

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `titre` | TEXT | NOT NULL |
| `description` | TEXT | NULL |
| `date_document` | TEXT | NOT NULL (date du document, ISO-8601) |
| `type_document` | TEXT | NOT NULL, CHECK IN (`PDF`, `WORD`, `EXCEL`, `IMAGE`) |
| `chemin_fichier` | TEXT | NOT NULL (clé R2) |
| `taille` | INTEGER | NOT NULL, DEFAULT 0, CHECK ≥ 0 (octets) |
| `niveau_confidentialite` | TEXT | NOT NULL, DEFAULT `'PUBLIC_INTERNE'`, CHECK IN (`PUBLIC_INTERNE`, `CONFIDENTIEL`, `SECRET`) |
| `date_archivage` | TEXT | NOT NULL, DEFAULT `datetime('now')` |
| `expediteur` | TEXT | NULL |
| `destinataire` | TEXT | NULL |
| `reference` | TEXT | NULL (référence diplomatique) |
| `mots_cles` | TEXT | NULL (mots-clés séparés par des virgules) |
| `dossier_id` | INTEGER | **NULL autorisé**, FK → `dossiers(id)` ON DELETE SET NULL |
| `archive_par` | INTEGER | NULL, FK → `utilisateurs(id)` ON DELETE SET NULL |
| `est_supprime` | INTEGER | NOT NULL, DEFAULT 0, CHECK IN (0,1) |
| `date_suppression` | TEXT | NULL (date de mise en corbeille) |
| `date_suppression_definitive` | TEXT | NULL (date de purge) |

Règles de la corbeille (rétention **2 mois**) :

1. mise à la corbeille : `est_supprime = 1`, `date_suppression = datetime('now')`
   et `date_suppression_definitive = datetime(date_suppression, '+2 months')` ;
2. un document reste restaurable tant que `date_suppression_definitive` n'est
   pas dépassée (remise à `est_supprime = 0`, les deux dates repassent à `NULL`) ;
3. purge : les documents dont `date_suppression_definitive <= datetime('now')`
   sont supprimés (fichier R2 puis ligne D1), selon une tâche planifiée.

Le déclenchement de la purge est laissé à l'application : la base ne fait que
porter les dates.

`ON DELETE SET NULL` sur `dossier_id` traduit l'association simple du rapport :
supprimer un dossier ne supprime pas ses documents, ils redeviennent sans
dossier (pas de composition).

### 3.7 `journal_audit`

Traçabilité des actions sensibles.

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `action` | TEXT | NOT NULL (ex. `documents.upload`, `roles.create`) |
| `date_action` | TEXT | NOT NULL, DEFAULT `datetime('now')` |
| `details` | TEXT | NULL (contexte lisible) |
| `utilisateur_id` | INTEGER | NULL, FK → `utilisateurs(id)` ON DELETE SET NULL — auteur de l'action |

`ON DELETE SET NULL` conserve l'historique même si le compte auteur est
supprimé. `utilisateur_id` peut être `NULL` pour une action système.

Index : `idx_journal_audit_utilisateur`, `idx_journal_audit_date`.

### 3.8 `sauvegardes`

Suivi des sauvegardes de l'archive.

| Colonne | Type | Contraintes |
| --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT |
| `date_sauvegarde` | TEXT | NOT NULL, DEFAULT `datetime('now')` |
| `type` | TEXT | NOT NULL (ex. `AUTO`, `MANUELLE`) |
| `chemin` | TEXT | NULL (emplacement de l'archive) |
| `statut` | TEXT | NOT NULL, DEFAULT `'REUSSIE'` (ex. `EN_COURS`, `REUSSIE`, `ECHEC`) |
| `taille` | INTEGER | NOT NULL, DEFAULT 0, CHECK ≥ 0 |
| `utilisateur_id` | INTEGER | NULL, FK → `utilisateurs(id)` ON DELETE SET NULL — administrateur ayant déclenché la sauvegarde |

`type` et `statut` sont volontairement libres : le rapport ne définit pas
d'énumération pour ces champs, ils relèvent de l'application.

## 4. Relations

```
roles (1) ──< (N) utilisateurs          utilisateurs.role_id → roles.id   (RESTRICT)
roles (1) ──< (N) role_permissions >── (1) permissions
utilisateurs (1) ──< (N) documents       documents.archive_par → utilisateurs.id (SET NULL)
utilisateurs (1) ──< (N) dossiers        dossiers.cree_par → utilisateurs.id     (SET NULL)
utilisateurs (1) ──< (N) journal_audit   journal_audit.utilisateur_id → utilisateurs.id (SET NULL)
utilisateurs (1) ──< (N) sauvegardes     sauvegardes.utilisateur_id → utilisateurs.id (SET NULL)
dossiers (0..1) ──< (N) documents        documents.dossier_id → dossiers.id     (SET NULL, NULLABLE)
```

Lecture du rapport :

- un utilisateur possède 0..* documents, crée 0..* dossiers, administre 0..*
  sauvegardes et génère 0..* entrées d'audit ;
- un document appartient à 0 ou 1 dossier (association simple, sans composition).

## 5. Index

| Index | But |
| --- | --- |
| `idx_roles_actif` | filtrer les rôles proposés à l'attribution |
| `idx_permissions_categorie` | regrouper les permissions par écran |
| `idx_role_permissions_permission` | retrouver les rôles portant une permission |
| `idx_utilisateurs_role` | lister les comptes d'un rôle |
| `idx_dossiers_statut` | filtrer les dossiers ouverts / clos |
| `idx_documents_titre` | recherche par titre |
| `idx_documents_type` | filtre par type de document |
| `idx_documents_confidentialite` | filtre par niveau de confidentialité |
| `idx_documents_date_document` | tri / filtre chronologique |
| `idx_documents_dossier` | documents d'un dossier |
| `idx_documents_corbeille` | filtre `est_supprime` + tri sur la date de purge |
| `idx_journal_audit_utilisateur` | audit par auteur |
| `idx_journal_audit_date` | audit chronologique |
| `idx_sauvegardes_utilisateur` | sauvegardes par administrateur |
| index unique `sqlite_autoindex_utilisateurs_1` | unicité de `email` (classement `NOCASE`) |

## 6. Données initiales

### 6.1 Rôles système (`est_systeme = 1`)

| Rôle | Intention |
| --- | --- |
| `AMBASSADEUR` | Chef de mission, accès étendu aux archives |
| `ATTACHE` | Dépôt et consultation des documents |
| `CONSEILLER` | Dépôt, consultation et classement des dossiers |
| `SECRETAIRE` | Dépôt et consultation des documents non confidentiels |
| `SECRETAIRE_INTERPRETE` | Dépôt et consultation des documents |
| `ADMINISTRATEUR` | Gestion des utilisateurs, rôles, sauvegardes |

### 6.2 Permissions de base

| Code | Catégorie |
| --- | --- |
| `documents.upload` | Documents |
| `documents.read` | Documents |
| `documents.read_confidential` | Documents |
| `documents.update` | Documents |
| `documents.delete` | Documents |
| `trash.restore` | Corbeille |
| `folders.manage` | Dossiers |
| `users.manage` | Administration |
| `roles.manage` | Administration |
| `audit.read` | Administration |
| `backups.manage` | Sauvegardes |

### 6.3 Attribution initiale

| Rôle | Nombre de permissions |
| --- | --- |
| `ADMINISTRATEUR` | 11 (toutes) |
| `AMBASSADEUR` | 9 |
| `CONSEILLER` | 5 |
| `ATTACHE` | 4 |
| `SECRETAIRE` | 2 |
| `SECRETAIRE_INTERPRETE` | 2 |

## 7. Appliquer la migration

```powershell
# Base D1 locale (développement)
npx.cmd wrangler d1 execute archive-numerique --local --file=migrations/0001_init_schema.sql

# Base D1 distante (production)
npx.cmd wrangler d1 execute archive-numerique --remote --file=migrations/0001_init_schema.sql
```

## 8. Valider le schéma

```powershell
node scripts/validate-schema.mjs
```

Le validateur exécute la migration dans une base SQLite en mémoire
(`node:sqlite`) et contrôle : présence des tables, clés étrangères, nullabilité
de `documents.dossier_id`, création/attribution d'un rôle personnalisé, rejet
des valeurs invalides par les `CHECK`, rejet d'un dossier inexistant, données
initiales, index de recherche et de corbeille, unicité insensible à la casse des
emails. Il sort en code 1 dès qu'un contrôle échoue.
