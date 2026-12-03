-- ===========================================================================
-- Archive numérique — Ambassade du Burundi à Moscou
-- Migration Supabase PostgreSQL (issue de D1 SQLite)
--
-- Adaptations SQLite → PostgreSQL :
--   - AUTOINCREMENT → SERIAL (ou GENERATED ALWAYS AS IDENTITY)
--   - datetime('now') → CURRENT_TIMESTAMP
--   - CHECK / NOT NULL inchangés
-- ===========================================================================

-- ============================================================================
-- Table `roles`
-- ============================================================================
CREATE TABLE roles (
  id            SERIAL PRIMARY KEY,
  nom           TEXT NOT NULL UNIQUE,
  description   TEXT,
  est_systeme   INTEGER NOT NULL DEFAULT 0 CHECK (est_systeme IN (0, 1)),
  actif         INTEGER NOT NULL DEFAULT 1 CHECK (actif IN (0, 1)),
  date_creation TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  date_maj      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_roles_actif ON roles (actif);

-- ============================================================================
-- Table `permissions`
-- ============================================================================
CREATE TABLE permissions (
  id            SERIAL PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  libelle       TEXT NOT NULL,
  categorie     TEXT NOT NULL,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_permissions_categorie ON permissions (categorie);

-- ============================================================================
-- Table `role_permissions`
-- ============================================================================
CREATE TABLE role_permissions (
  role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX idx_role_permissions_permission ON role_permissions (permission_id);

-- ============================================================================
-- Table `utilisateurs`
-- ============================================================================
CREATE TABLE utilisateurs (
  id            SERIAL PRIMARY KEY,
  nom           TEXT NOT NULL,
  prenom        TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  mot_de_passe  TEXT NOT NULL,
  role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  actif         INTEGER NOT NULL DEFAULT 1 CHECK (actif IN (0, 1)),
  date_creation TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  date_maj      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_utilisateurs_role ON utilisateurs (role_id);

-- ============================================================================
-- Table `dossiers`
-- ============================================================================
CREATE TABLE dossiers (
  id            SERIAL PRIMARY KEY,
  nom           TEXT NOT NULL,
  description   TEXT,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  statut        TEXT NOT NULL DEFAULT 'EN_COURS' CHECK (statut IN ('EN_COURS', 'CLOS')),
  cree_par      INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL
);
CREATE INDEX idx_dossiers_statut ON dossiers (statut);

-- ============================================================================
-- Table `documents`
-- ============================================================================
CREATE TABLE documents (
  id                          SERIAL PRIMARY KEY,
  titre                       TEXT NOT NULL,
  description                 TEXT,
  date_document               TEXT NOT NULL,
  type_document               TEXT NOT NULL CHECK (type_document IN ('PDF', 'WORD', 'EXCEL', 'IMAGE')),
  chemin_fichier              TEXT NOT NULL,
  taille                      INTEGER NOT NULL DEFAULT 0 CHECK (taille >= 0),
  niveau_confidentialite      TEXT NOT NULL DEFAULT 'PUBLIC_INTERNE'
                              CHECK (niveau_confidentialite IN ('PUBLIC_INTERNE', 'CONFIDENTIEL', 'SECRET')),
  date_archivage              TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expediteur                  TEXT,
  destinataire                TEXT,
  reference                   TEXT,
  mots_cles                   TEXT,
  dossier_id                  INTEGER REFERENCES dossiers(id) ON DELETE SET NULL,
  archive_par                 INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL,
  est_supprime                 INTEGER NOT NULL DEFAULT 0 CHECK (est_supprime IN (0, 1)),
  date_suppression                TIMESTAMPTZ,
  date_suppression_definitive     TIMESTAMPTZ,
  CONSTRAINT chk_documents_corbeille CHECK (
    (est_supprime = 0 AND date_suppression IS NULL AND date_suppression_definitive IS NULL)
    OR
    (est_supprime = 1 AND date_suppression IS NOT NULL AND date_suppression_definitive IS NOT NULL)
  )
);
CREATE INDEX idx_documents_titre ON documents (titre);
CREATE INDEX idx_documents_type ON documents (type_document);
CREATE INDEX idx_documents_confidentialite ON documents (niveau_confidentialite);
CREATE INDEX idx_documents_date_document ON documents (date_document);
CREATE INDEX idx_documents_dossier ON documents (dossier_id);
CREATE INDEX idx_documents_corbeille ON documents (est_supprime, date_suppression_definitive);

-- ============================================================================
-- Table `journal_audit`
-- ============================================================================
CREATE TABLE journal_audit (
  id            SERIAL PRIMARY KEY,
  action        TEXT NOT NULL,
  date_action   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  details       TEXT,
  utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL
);
CREATE INDEX idx_journal_audit_utilisateur ON journal_audit (utilisateur_id);
CREATE INDEX idx_journal_audit_date ON journal_audit (date_action);

-- ============================================================================
-- Table `sauvegardes`
-- ============================================================================
CREATE TABLE sauvegardes (
  id            SERIAL PRIMARY KEY,
  date_sauvegarde TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  type          TEXT NOT NULL,
  chemin        TEXT,
  statut        TEXT NOT NULL DEFAULT 'REUSSIE',
  taille        INTEGER NOT NULL DEFAULT 0 CHECK (taille >= 0),
  utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL
);
CREATE INDEX idx_sauvegardes_utilisateur ON sauvegardes (utilisateur_id);

-- ============================================================================
-- DONNÉES INITIALES
-- ============================================================================

-- Rôles système
INSERT INTO roles (nom, description, est_systeme, actif) VALUES
  ('AMBASSADEUR',          'Chef de mission : accès complet aux archives diplomatiques.', 1, 1),
  ('ATTACHE',              'Attaché : dépôt et consultation des documents.', 1, 1),
  ('CONSEILLER',           'Conseiller : dépôt, consultation et classement des dossiers.', 1, 1),
  ('SECRETAIRE',           'Secrétaire : dépôt et consultation des documents non confidentiels.', 1, 1),
  ('SECRETAIRE_INTERPRETE','Secrétaire interprète : dépôt et consultation des documents.', 1, 1),
  ('ADMINISTRATEUR',       'Administrateur : gestion des utilisateurs, des rôles et des sauvegardes.', 1, 1);

-- Permissions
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

-- Permissions pour chaque rôle
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('users.manage', 'roles.manage', 'audit.read', 'backups.manage')
WHERE r.nom = 'ADMINISTRATEUR';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('documents.upload', 'documents.read', 'documents.read_confidential', 'documents.update', 'documents.delete', 'trash.restore', 'folders.manage', 'audit.read', 'backups.manage')
WHERE r.nom = 'AMBASSADEUR';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('documents.upload', 'documents.read', 'documents.update', 'folders.manage')
WHERE r.nom = 'CONSEILLER';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('documents.upload', 'documents.read', 'documents.update')
WHERE r.nom = 'ATTACHE';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('documents.upload', 'documents.read')
WHERE r.nom = 'SECRETAIRE';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('documents.upload', 'documents.read')
WHERE r.nom = 'SECRETAIRE_INTERPRETE';
