-- ===========================================================================
-- Archive numérique — Ambassade du Burundi à Moscou
-- Migration 0001 : schéma initial de la base D1 (SQLite)
--
-- Ce fichier crée l'intégralité du modèle de données du cahier des charges
-- (section IV.5.3 du rapport) avec deux adaptations volontaires :
--   1. Le rôle n'est PAS une énumération : c'est une table dynamique
--      (`roles`) que l'administrateur peut enrichir sans migration.
--   2. Un modèle de permissions (`permissions` + `role_permissions`) rend
--      cette malléabilité réellement exploitable.
-- Les autres énumérations du rapport (type de document, niveau de
-- confidentialité, statut de dossier) restent contraintes par CHECK.
--
-- Conventions :
--   - noms de tables et de colonnes en snake_case ;
--   - clés primaires INTEGER PRIMARY KEY AUTOINCREMENT ;
--   - horodatages TEXT au format ISO-8601 (datetime('now')) ;
--   - aucun BEGIN/COMMIT : D1 gère la transaction de migration lui-même.
-- ===========================================================================

-- Active la vérification des clés étrangères pour la connexion courante.
-- (D1 les applique toujours ; ce PRAGMA rend le comportement explicite et
-- permet au validateur node:sqlite de tester les contraintes.)
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Table `roles` : table DYNAMIQUE des rôles (remplace l'énumération du rapport).
-- L'administrateur peut insérer un nouveau rôle sans modifier ce schéma ;
-- `est_systeme` distingue les 6 rôles fournis des rôles créés par l'Ambassade.
-- Aucun CHECK ne fige la liste des noms : c'est le point central de la décision
-- d'architecture (voir docs/schema.md).
-- ---------------------------------------------------------------------------
CREATE TABLE roles (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nom           TEXT    NOT NULL UNIQUE,             -- libellé du rôle, unique
  description   TEXT,                                -- usage prévu du rôle
  est_systeme   INTEGER NOT NULL DEFAULT 0           -- 1 = rôle livré avec l'application
                CHECK (est_systeme IN (0, 1)),
  actif         INTEGER NOT NULL DEFAULT 1           -- 0 = rôle désactivé (conservé pour l'historique)
                CHECK (actif IN (0, 1)),
  date_creation TEXT    NOT NULL DEFAULT (datetime('now')),
  date_maj      TEXT    NOT NULL DEFAULT (datetime('now')) -- mise à jour applicative
);

CREATE INDEX idx_roles_actif ON roles (actif);

-- ---------------------------------------------------------------------------
-- Table `permissions` : catalogue des actions autorisées.
-- Les codes sont stables et utilisés par le code applicatif
-- (ex. documents.upload, documents.read_confidential, users.manage).
-- ---------------------------------------------------------------------------
CREATE TABLE permissions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT    NOT NULL UNIQUE,             -- identifiant technique (ex. documents.upload)
  libelle       TEXT    NOT NULL,                    -- libellé affiché en français
  categorie     TEXT    NOT NULL,                    -- regroupement d'affichage (Documents, Administration...)
  date_creation TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_permissions_categorie ON permissions (categorie);

-- ---------------------------------------------------------------------------
-- Table `role_permissions` : association N-N entre rôles et permissions.
-- La clé primaire composite empêche d'attribuer deux fois la même permission
-- à un même rôle. Les suppressions en cascade nettoient les associations.
-- ---------------------------------------------------------------------------
CREATE TABLE role_permissions (
  role_id       INTEGER NOT NULL,
  permission_id INTEGER NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id)       REFERENCES roles (id)       ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
);

-- Index utile pour retrouver les rôles portant une permission donnée.
CREATE INDEX idx_role_permissions_permission ON role_permissions (permission_id);

-- ---------------------------------------------------------------------------
-- Table `utilisateurs` : comptes de l'Ambassade.
-- `mot_de_passe` stocke uniquement une empreinte (hash), jamais le mot de passe
-- en clair. L'email est unique et comparé sans tenir compte de la casse grâce à
-- COLLATE NOCASE (l'index unique généré par la contrainte hérite du classement).
-- `role_id` pointe vers la table dynamique `roles`.
-- ---------------------------------------------------------------------------
CREATE TABLE utilisateurs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nom           TEXT    NOT NULL,
  prenom        TEXT    NOT NULL,
  email         TEXT    NOT NULL COLLATE NOCASE UNIQUE, -- unicité insensible à la casse
  mot_de_passe  TEXT    NOT NULL,                       -- empreinte du mot de passe (hash)
  role_id       INTEGER NOT NULL,
  actif         INTEGER NOT NULL DEFAULT 1              -- 0 = compte désactivé
                CHECK (actif IN (0, 1)),
  date_creation TEXT    NOT NULL DEFAULT (datetime('now')),
  date_maj      TEXT    NOT NULL DEFAULT (datetime('now')),
  -- Un rôle utilisé par des comptes ne peut pas être supprimé (RESTRICT).
  FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT
);

-- Index de filtre par rôle (l'index unique sur email est créé automatiquement).
CREATE INDEX idx_utilisateurs_role ON utilisateurs (role_id);

-- ---------------------------------------------------------------------------
-- Table `dossiers` : dossiers VIRTUELS.
-- Le rapport précise qu'aucun dossier physique n'existe : le regroupement des
-- documents est purement logique (métadonnée `documents.dossier_id`).
-- `statut` reprend l'énumération du rapport, contrainte par CHECK.
-- ---------------------------------------------------------------------------
CREATE TABLE dossiers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nom           TEXT    NOT NULL,
  description   TEXT,
  date_creation TEXT    NOT NULL DEFAULT (datetime('now')),
  statut        TEXT    NOT NULL DEFAULT 'EN_COURS'
                CHECK (statut IN ('EN_COURS', 'CLOS')),
  cree_par      INTEGER,                             -- auteur de la création (0..1 utilisateur)
  FOREIGN KEY (cree_par) REFERENCES utilisateurs (id) ON DELETE SET NULL
);

CREATE INDEX idx_dossiers_statut ON dossiers (statut);

-- ---------------------------------------------------------------------------
-- Table `documents` : métadonnées des documents archivés.
-- Les fichiers binaires ne sont PAS stockés ici : `chemin_fichier` contient la
-- clé de l'objet dans le bucket R2.
-- Corbeille : `est_supprime` = 1, `date_suppression` = date de mise en
-- corbeille, `date_suppression_definitive` = date de purge (date de mise en
-- corbeille + 2 mois). Le déclenchement de la purge est laissé à l'application.
-- `dossier_id` est NULLABLE : un document peut exister hors de tout dossier
-- (association simple 0..1, sans composition).
-- ---------------------------------------------------------------------------
CREATE TABLE documents (
  id                          INTEGER PRIMARY KEY AUTOINCREMENT,
  titre                       TEXT    NOT NULL,
  description                 TEXT,
  date_document               TEXT    NOT NULL,        -- date du document (ISO-8601)
  type_document               TEXT    NOT NULL
                              CHECK (type_document IN ('PDF', 'WORD', 'EXCEL', 'IMAGE')),
  chemin_fichier              TEXT    NOT NULL,        -- clé de l'objet dans R2
  taille                      INTEGER NOT NULL DEFAULT 0
                              CHECK (taille >= 0),     -- taille en octets
  niveau_confidentialite      TEXT    NOT NULL DEFAULT 'PUBLIC_INTERNE'
                              CHECK (niveau_confidentialite IN ('PUBLIC_INTERNE', 'CONFIDENTIEL', 'SECRET')),
  date_archivage              TEXT    NOT NULL DEFAULT (datetime('now')),
  expediteur                  TEXT,
  destinataire                TEXT,
  reference                   TEXT,                    -- référence diplomatique (courrier, note...)
  mots_cles                   TEXT,                    -- mots-clés séparés par des virgules
  dossier_id                  INTEGER,                 -- NULL = document sans dossier
  archive_par                 INTEGER,                 -- utilisateur ayant déposé le document
  est_supprime                INTEGER NOT NULL DEFAULT 0
                              CHECK (est_supprime IN (0, 1)),
  date_suppression            TEXT,                    -- NULL tant que le document est actif
  date_suppression_definitive TEXT,                    -- date de purge = date_suppression + 2 mois
  -- Cohérence de la corbeille garantie par la base (et pas seulement par
  -- l'application) : un document actif ne porte aucune date de suppression ;
  -- un document en corbeille porte obligatoirement les deux dates, ce qui rend
  -- la purge calculable sans risque de ligne incohérente.
  CONSTRAINT chk_documents_corbeille CHECK (
    (est_supprime = 0 AND date_suppression IS NULL AND date_suppression_definitive IS NULL)
    OR
    (est_supprime = 1 AND date_suppression IS NOT NULL AND date_suppression_definitive IS NOT NULL)
  ),
  -- Supprimer un dossier ne supprime pas ses documents : ils redeviennent orphelins.
  FOREIGN KEY (dossier_id) REFERENCES dossiers (id) ON DELETE SET NULL,
  FOREIGN KEY (archive_par) REFERENCES utilisateurs (id) ON DELETE SET NULL
);

-- Index de recherche (filtres et tri des écrans « Archives » / « Recherche »).
CREATE INDEX idx_documents_titre            ON documents (titre);
CREATE INDEX idx_documents_type             ON documents (type_document);
CREATE INDEX idx_documents_confidentialite  ON documents (niveau_confidentialite);
CREATE INDEX idx_documents_date_document    ON documents (date_document);
CREATE INDEX idx_documents_dossier          ON documents (dossier_id);
-- Index de la corbeille : filtre `est_supprime` + tri sur la date de purge.
CREATE INDEX idx_documents_corbeille        ON documents (est_supprime, date_suppression_definitive);

-- ---------------------------------------------------------------------------
-- Table `journal_audit` : traçabilité des actions.
-- `utilisateur_id` porte l'auteur de l'action ; il est NULLABLE et passe à NULL
-- si le compte est supprimé afin de conserver l'historique (pas de cascade).
-- ---------------------------------------------------------------------------
CREATE TABLE journal_audit (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  action        TEXT    NOT NULL,                    -- ex. documents.upload, roles.create
  date_action   TEXT    NOT NULL DEFAULT (datetime('now')),
  details       TEXT,                                -- contexte lisible (JSON ou texte)
  utilisateur_id INTEGER,                            -- auteur de l'action (peut être NULL : système)
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs (id) ON DELETE SET NULL
);

CREATE INDEX idx_journal_audit_utilisateur ON journal_audit (utilisateur_id);
CREATE INDEX idx_journal_audit_date        ON journal_audit (date_action);

-- ---------------------------------------------------------------------------
-- Table `sauvegardes` : suivi des sauvegardes de l'archive.
-- `utilisateur_id` identifie l'administrateur ayant lancé la sauvegarde.
-- ---------------------------------------------------------------------------
CREATE TABLE sauvegardes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  date_sauvegarde TEXT  NOT NULL DEFAULT (datetime('now')),
  type          TEXT    NOT NULL,                    -- ex. AUTO / MANUELLE (valeurs libres)
  chemin        TEXT,                                -- emplacement de l'archive de sauvegarde
  statut        TEXT    NOT NULL DEFAULT 'REUSSIE',  -- ex. EN_COURS / REUSSIE / ECHEC
  taille        INTEGER NOT NULL DEFAULT 0
                CHECK (taille >= 0),
  utilisateur_id INTEGER,                            -- administrateur ayant déclenché la sauvegarde
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs (id) ON DELETE SET NULL
);

CREATE INDEX idx_sauvegardes_utilisateur ON sauvegardes (utilisateur_id);

-- ===========================================================================
-- DONNÉES INITIALES
-- ===========================================================================

-- Les 6 rôles du rapport, marqués `est_systeme = 1` (non supprimables par
-- l'interface ; l'administrateur peut en créer d'autres librement).
INSERT INTO roles (nom, description, est_systeme, actif) VALUES
  ('AMBASSADEUR',          'Chef de mission : accès complet aux archives diplomatiques.', 1, 1),
  ('ATTACHE',              'Attaché : dépôt et consultation des documents.', 1, 1),
  ('CONSEILLER',           'Conseiller : dépôt, consultation et classement des dossiers.', 1, 1),
  ('SECRETAIRE',           'Secrétaire : dépôt et consultation des documents non confidentiels.', 1, 1),
  ('SECRETAIRE_INTERPRETE','Secrétaire interprète : dépôt et consultation des documents.', 1, 1),
  ('ADMINISTRATEUR',       'Administrateur : gestion des utilisateurs, des rôles et des sauvegardes.', 1, 1);

-- Catalogue de permissions de base, regroupé par catégorie d'écran.
INSERT INTO permissions (code, libelle, categorie) VALUES
  ('documents.upload',           'Déposer un document dans l''archive',                 'Documents'),
  ('documents.read',             'Consulter les documents publics internes',            'Documents'),
  ('documents.read_confidential','Consulter les documents confidentiels et secrets',    'Documents'),
  ('documents.update',           'Modifier les métadonnées d''un document',             'Documents'),
  ('documents.delete',           'Mettre un document à la corbeille',                   'Documents'),
  ('trash.restore',              'Restaurer ou purger définitivement un document',      'Corbeille'),
  ('folders.manage',             'Créer, modifier et clore les dossiers virtuels',      'Dossiers'),
  ('users.manage',               'Créer, modifier et désactiver les utilisateurs',      'Administration'),
  ('roles.manage',               'Créer des rôles et attribuer des permissions',        'Administration'),
  ('audit.read',                 'Consulter le journal d''audit',                       'Administration'),
  ('backups.manage',             'Lancer et consulter les sauvegardes',                 'Sauvegardes');

-- Attribution des permissions aux rôles système.
-- La matrice applique le rapport de stage : l'accès aux documents confidentiels
-- est réservé à l'AMBASSADEUR et, au niveau applicatif, au propriétaire du
-- document (documents.archive_par). Voir docs/schema.md § 6.3.

-- ADMINISTRATEUR : périmètre technique uniquement (rapport p.31 : « gère les
-- comptes utilisateurs et les sauvegardes »). Il n'a AUCUN accès documentaire,
-- en particulier pas `documents.read_confidential` : dans une ambassade,
-- l'administrateur technique ne doit pas voir les documents classifiés.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p
WHERE r.nom = 'ADMINISTRATEUR'
  AND p.code IN ('users.manage', 'roles.manage', 'audit.read', 'backups.manage');

-- AMBASSADEUR : accès documentaire complet, y compris aux documents
-- confidentiels et secrets (seul rôle du rapport à disposer de ce droit).
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p
WHERE r.nom = 'AMBASSADEUR'
  AND p.code IN (
    'documents.upload', 'documents.read', 'documents.read_confidential',
    'documents.update', 'documents.delete', 'trash.restore',
    'folders.manage', 'audit.read', 'backups.manage'
  );

-- CONSEILLER : dépôt, consultation des documents PUBLICS et classement
-- (rapport p.23 : le conseiller « consulte les documents publics »).
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p
WHERE r.nom = 'CONSEILLER'
  AND p.code IN (
    'documents.upload', 'documents.read', 'documents.update', 'folders.manage'
  );

-- ATTACHE : dépôt, consultation des documents PUBLICS et modification des
-- métadonnées (rapport p.23 : mêmes droits que le conseiller, domaine militaire).
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p
WHERE r.nom = 'ATTACHE'
  AND p.code IN ('documents.upload', 'documents.read', 'documents.update');

-- SECRETAIRE : dépôt et consultation des documents non confidentiels.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p
WHERE r.nom = 'SECRETAIRE'
  AND p.code IN ('documents.upload', 'documents.read');

-- SECRETAIRE_INTERPRETE : mêmes droits de base que la secrétaire.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles AS r
JOIN permissions AS p
WHERE r.nom = 'SECRETAIRE_INTERPRETE'
  AND p.code IN ('documents.upload', 'documents.read');
