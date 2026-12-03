/**
 * Tests QA indépendants du schéma D1 — Tâche 2.
 *
 * Lancement : node --test tests/
 *
 * Chaque test ouvre une base SQLite en mémoire (`node:sqlite`), y exécute
 * l'intégralité de `migrations/0001_init_schema.sql` puis vérifie un point
 * précis. La connexion est créée avec `enableForeignKeyConstraints: false`
 * afin de prouver que c'est bien le `PRAGMA foreign_keys = ON` de la migration
 * qui rend les clés étrangères effectives, et non un réglage par défaut de Node.
 *
 * Aucune dépendance externe n'est requise : uniquement la bibliothèque
 * standard de Node.js (>= 22.5 pour node:sqlite ; testé avec Node 24).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

// Migration lue une seule fois : c'est le fichier réellement livré qui est testé.
const MIGRATION = readFileSync(
  new URL("../migrations/0001_init_schema.sql", import.meta.url),
  "utf8",
);

/** Tables attendues par le cahier des charges (section IV.5.3). */
const TABLES_ATTENDUES = [
  "roles",
  "permissions",
  "role_permissions",
  "utilisateurs",
  "dossiers",
  "documents",
  "journal_audit",
  "sauvegardes",
];

/** Index explicitement créés par la migration (hors index automatiques). */
const INDEX_ATTENDUS = [
  "idx_roles_actif",
  "idx_permissions_categorie",
  "idx_role_permissions_permission",
  "idx_utilisateurs_role",
  "idx_dossiers_statut",
  "idx_documents_titre",
  "idx_documents_type",
  "idx_documents_confidentialite",
  "idx_documents_date_document",
  "idx_documents_dossier",
  "idx_documents_corbeille",
  "idx_journal_audit_utilisateur",
  "idx_journal_audit_date",
  "idx_sauvegardes_utilisateur",
];

/**
 * Ouvre une base en mémoire, exécute la migration et renvoie la connexion.
 * Les clés étrangères sont désactivées à l'ouverture pour vérifier que la
 * migration les active elle-même.
 * @returns {DatabaseSync} Connexion SQLite prête à l'emploi.
 */
function creerBase() {
  const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false });
  db.exec(MIGRATION);
  return db;
}

/** Insère un document minimal et renvoie son identifiant. */
function insererDocument(
  db,
  {
    titre = "Note verbale de test",
    typeDocument = "PDF",
    niveau = "PUBLIC_INTERNE",
    dossierId = null,
    chemin = "documents/note-verbale.pdf",
  } = {},
) {
  const resultat = db
    .prepare(
      `INSERT INTO documents
         (titre, date_document, type_document, chemin_fichier, niveau_confidentialite, dossier_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(titre, "2024-01-15", typeDocument, chemin, niveau, dossierId);
  return Number(resultat.lastInsertRowid);
}

/** Insère un utilisateur et renvoie son identifiant. */
function insererUtilisateur(db, { email, roleId, nom = "Ntibantunganya", prenom = "Jean" }) {
  const resultat = db
    .prepare(
      "INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role_id) VALUES (?, ?, ?, ?, ?)",
    )
    .run(nom, prenom, email, "empreinte-factice-de-mot-de-passe", roleId);
  return Number(resultat.lastInsertRowid);
}

/** Renvoie l'identifiant d'un rôle système à partir de son nom. */
function idRole(db, nom) {
  return db.prepare("SELECT id FROM roles WHERE nom = ?").get(nom).id;
}

// ---------------------------------------------------------------------------
// 1. Chargement complet du schéma
// ---------------------------------------------------------------------------

test("la migration s'exécute intégralement et crée les 8 tables attendues", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((ligne) => ligne.name);

  for (const table of TABLES_ATTENDUES) {
    assert.ok(tables.includes(table), `table manquante : ${table}`);
  }
  assert.equal(tables.length, TABLES_ATTENDUES.length, `tables inattendues : ${tables.join(", ")}`);
});

test("les clés étrangères sont rendues effectives par la migration (PRAGMA explicite)", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  assert.equal(
    db.prepare("PRAGMA foreign_keys").get().foreign_keys,
    1,
    "PRAGMA foreign_keys n'est pas actif après la migration",
  );
});

test("la migration ne contient aucune transaction explicite (contrainte D1)", () => {
  assert.doesNotMatch(MIGRATION, /^\s*(BEGIN|COMMIT|ROLLBACK)\b/im);
});

test("tous les index déclarés par la migration sont présents", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const index = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
    .all()
    .map((ligne) => ligne.name);

  for (const nom of INDEX_ATTENDUS) {
    assert.ok(index.includes(nom), `index manquant : ${nom}`);
  }
});

// ---------------------------------------------------------------------------
// 2. Données initiales (rôles, permissions, associations)
// ---------------------------------------------------------------------------

test("les 6 rôles système, 11 permissions et 33 associations sont insérés", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const roles = db
    .prepare("SELECT nom FROM roles WHERE est_systeme = 1 ORDER BY nom")
    .all()
    .map((ligne) => ligne.nom);
  assert.deepEqual(roles, [
    "ADMINISTRATEUR",
    "AMBASSADEUR",
    "ATTACHE",
    "CONSEILLER",
    "SECRETAIRE",
    "SECRETAIRE_INTERPRETE",
  ]);

  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM permissions").get().n, 11);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM role_permissions").get().n, 33);
  assert.equal(
    db
      .prepare(
        `SELECT COUNT(*) AS n
           FROM role_permissions AS rp
           JOIN roles AS r ON r.id = rp.role_id
          WHERE r.nom = 'ADMINISTRATEUR'`,
      )
      .get().n,
    11,
    "l'ADMINISTRATEUR doit posséder les 11 permissions",
  );
});

// ---------------------------------------------------------------------------
// 3. Malléabilité des rôles : exigence centrale de la Tâche 2
// ---------------------------------------------------------------------------

test("un rôle ARCHIVISTE_TEST est créable, permissionnable et attribuable à un utilisateur", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  // Création du rôle sans aucune migration.
  const roleId = Number(
    db
      .prepare("INSERT INTO roles (nom, description, est_systeme, actif) VALUES (?, ?, 0, 1)")
      .run("ARCHIVISTE_TEST", "Rôle personnalisé créé par le test QA.").lastInsertRowid,
  );
  const role = db.prepare("SELECT nom, est_systeme FROM roles WHERE id = ?").get(roleId);
  assert.equal(role.nom, "ARCHIVISTE_TEST");
  assert.equal(role.est_systeme, 0, "le rôle personnalisé ne doit pas être marqué système");

  // Attribution d'une permission existante au rôle personnalisé.
  db.prepare(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT ?, id FROM permissions WHERE code = ?`,
  ).run(roleId, "documents.upload");
  const permissions = db
    .prepare(
      `SELECT p.code
         FROM role_permissions AS rp
         JOIN permissions AS p ON p.id = rp.permission_id
        WHERE rp.role_id = ?`,
    )
    .all(roleId)
    .map((ligne) => ligne.code);
  assert.deepEqual(permissions, ["documents.upload"]);

  // Affectation du rôle personnalisé à un utilisateur.
  const utilisateurId = insererUtilisateur(db, {
    email: "archiviste.test@ambassade.bi",
    roleId,
  });
  const jointure = db
    .prepare(
      `SELECT u.email, r.nom AS role
         FROM utilisateurs AS u
         JOIN roles AS r ON r.id = u.role_id
        WHERE u.id = ?`,
    )
    .get(utilisateurId);
  assert.equal(jointure.email, "archiviste.test@ambassade.bi");
  assert.equal(jointure.role, "ARCHIVISTE_TEST");
});

test("aucune liste de noms de rôles n'est figée : un nom libre est accepté", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  // Un CHECK (role IN (...)) ferait échouer cette insertion : c'est le test
  // qui prouve que le rôle est bien une donnée dynamique.
  db.prepare("INSERT INTO roles (nom) VALUES (?)").run("Chargé de mission (essai)");
  assert.ok(db.prepare("SELECT id FROM roles WHERE nom = ?").get("Chargé de mission (essai)"));
});

test("un rôle encore attribué ne peut pas être supprimé (ON DELETE RESTRICT)", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const roleId = Number(
    db.prepare("INSERT INTO roles (nom) VALUES (?)").run("ROLE_EPHEMERE").lastInsertRowid,
  );
  const utilisateurId = insererUtilisateur(db, { email: "ephemere@ambassade.bi", roleId });

  assert.throws(
    () => db.prepare("DELETE FROM roles WHERE id = ?").run(roleId),
    /FOREIGN KEY constraint failed/,
  );

  // Après suppression du compte, le rôle devient supprimable.
  assert.doesNotThrow(() => db.prepare("DELETE FROM utilisateurs WHERE id = ?").run(utilisateurId));
  assert.doesNotThrow(() => db.prepare("DELETE FROM roles WHERE id = ?").run(roleId));
});

test("supprimer un rôle nettoie ses associations de permissions (ON DELETE CASCADE)", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const roleId = Number(
    db.prepare("INSERT INTO roles (nom) VALUES (?)").run("ROLE_A_SUPPRIMER").lastInsertRowid,
  );
  db.prepare(
    "INSERT INTO role_permissions (role_id, permission_id) SELECT ?, id FROM permissions WHERE code = ?",
  ).run(roleId, "documents.read");
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM role_permissions WHERE role_id = ?").get(roleId).n,
    1,
  );

  db.prepare("DELETE FROM roles WHERE id = ?").run(roleId);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM role_permissions WHERE role_id = ?").get(roleId).n,
    0,
  );
});

// ---------------------------------------------------------------------------
// 4. Contraintes CHECK
// ---------------------------------------------------------------------------

test("un type_document invalide est rejeté par CHECK", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  assert.throws(
    () => insererDocument(db, { typeDocument: "AUDIO" }),
    /CHECK constraint failed/,
  );
  // Les quatre valeurs autorisées restent acceptées.
  for (const type of ["PDF", "WORD", "EXCEL", "IMAGE"]) {
    assert.doesNotThrow(() => insererDocument(db, { typeDocument: type, titre: `Type ${type}` }));
  }
});

test("un niveau_confidentialite invalide est rejeté par CHECK", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  assert.throws(
    () => insererDocument(db, { niveau: "TOP_SECRET" }),
    /CHECK constraint failed/,
  );
  for (const niveau of ["PUBLIC_INTERNE", "CONFIDENTIEL", "SECRET"]) {
    assert.doesNotThrow(() => insererDocument(db, { niveau, titre: `Niveau ${niveau}` }));
  }
});

test("un statut de dossier invalide est rejeté par CHECK", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  assert.throws(
    () => db.prepare("INSERT INTO dossiers (nom, statut) VALUES (?, ?)").run("Dossier", "ARCHIVE"),
    /CHECK constraint failed/,
  );
  for (const statut of ["EN_COURS", "CLOS"]) {
    assert.doesNotThrow(() =>
      db.prepare("INSERT INTO dossiers (nom, statut) VALUES (?, ?)").run(`Dossier ${statut}`, statut),
    );
  }
});

test("les CHECK numériques (taille, est_supprime, actif) sont effectifs", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  // Le document est d'abord inséré avec une taille valide (0 par défaut),
  // puis les colonnes contraintes sont attaquées par UPDATE.
  const id = insererDocument(db, { titre: "Taille à vérifier" });
  assert.throws(
    () => db.prepare("UPDATE documents SET taille = -1 WHERE id = ?").run(id),
    /CHECK constraint failed/,
  );
  assert.throws(
    () => db.prepare("UPDATE documents SET est_supprime = 2 WHERE id = ?").run(id),
    /CHECK constraint failed/,
  );
  assert.throws(
    () => db.prepare("UPDATE roles SET actif = 2 WHERE nom = 'SECRETAIRE'").run(),
    /CHECK constraint failed/,
  );
});

// ---------------------------------------------------------------------------
// 5. Intégrité référentielle des dossiers
// ---------------------------------------------------------------------------

test("un document sans dossier (dossier_id NULL) est accepté", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const id = insererDocument(db, { titre: "Note sans dossier" });
  const document = db.prepare("SELECT dossier_id FROM documents WHERE id = ?").get(id);
  assert.equal(document.dossier_id, null);
});

test("un document référençant un dossier inexistant est rejeté (clé étrangère)", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  assert.throws(
    () => insererDocument(db, { titre: "Dossier fantôme", dossierId: 999_999 }),
    /FOREIGN KEY constraint failed/,
  );
});

test("supprimer un dossier conserve ses documents et remet dossier_id à NULL", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const dossierId = Number(
    db.prepare("INSERT INTO dossiers (nom) VALUES (?)").run("Dossier diplomatique").lastInsertRowid,
  );
  const documentId = insererDocument(db, { titre: "Document classé", dossierId });
  assert.equal(
    db.prepare("SELECT dossier_id FROM documents WHERE id = ?").get(documentId).dossier_id,
    dossierId,
  );

  db.prepare("DELETE FROM dossiers WHERE id = ?").run(dossierId);
  const document = db.prepare("SELECT id, dossier_id FROM documents WHERE id = ?").get(documentId);
  assert.ok(document, "le document ne doit pas être supprimé avec le dossier");
  assert.equal(document.dossier_id, null);
});

// ---------------------------------------------------------------------------
// 6. Unicité des emails
// ---------------------------------------------------------------------------

test("un email en double est rejeté (unicité stricte et insensible à la casse)", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const roleId = idRole(db, "SECRETAIRE");
  insererUtilisateur(db, { email: "doublon@ambassade.bi", roleId });

  assert.throws(
    () => insererUtilisateur(db, { email: "doublon@ambassade.bi", roleId, nom: "Autre" }),
    /UNIQUE constraint failed: utilisateurs.email/,
  );
  assert.throws(
    () => insererUtilisateur(db, { email: "DOUBLON@AMBASSADE.BI", roleId, nom: "Autre" }),
    /UNIQUE constraint failed: utilisateurs.email/,
  );
});

// ---------------------------------------------------------------------------
// 7. Corbeille : suppression logique puis restauration
// ---------------------------------------------------------------------------

test("la corbeille permet une suppression logique puis une restauration", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const id = insererDocument(db, { titre: "Document à mettre à la corbeille" });

  // Mise à la corbeille : rétention de 2 mois.
  db.prepare(
    `UPDATE documents
        SET est_supprime = 1,
            date_suppression = datetime('now'),
            date_suppression_definitive = datetime('now', '+2 months')
      WHERE id = ?`,
  ).run(id);

  const supprime = db
    .prepare(
      `SELECT est_supprime, date_suppression, date_suppression_definitive
         FROM documents WHERE id = ?`,
    )
    .get(id);
  assert.equal(supprime.est_supprime, 1);
  assert.match(supprime.date_suppression, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.match(supprime.date_suppression_definitive, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.ok(
    supprime.date_suppression_definitive > supprime.date_suppression,
    "la date de purge doit être postérieure à la mise en corbeille",
  );

  // Le document n'apparaît plus dans la liste des documents actifs.
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM documents WHERE est_supprime = 0 AND id = ?").get(id).n,
    0,
  );

  // Restauration : les trois colonnes de corbeille repassent à l'état initial.
  db.prepare(
    `UPDATE documents
        SET est_supprime = 0,
            date_suppression = NULL,
            date_suppression_definitive = NULL
      WHERE id = ?`,
  ).run(id);

  const restaure = db
    .prepare(
      `SELECT est_supprime, date_suppression, date_suppression_definitive
         FROM documents WHERE id = ?`,
    )
    .get(id);
  assert.equal(restaure.est_supprime, 0);
  assert.equal(restaure.date_suppression, null);
  assert.equal(restaure.date_suppression_definitive, null);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM documents WHERE est_supprime = 0 AND id = ?").get(id).n,
    1,
  );
});

test("la purge sélectionne les documents dont la date définitive est échue", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const echue = insererDocument(db, { titre: "Document échu" });
  const future = insererDocument(db, { titre: "Document encore restaurable" });

  db.prepare(
    `UPDATE documents
        SET est_supprime = 1,
            date_suppression = '2024-01-01 00:00:00',
            date_suppression_definitive = '2024-03-01 00:00:00'
      WHERE id = ?`,
  ).run(echue);
  db.prepare(
    `UPDATE documents
        SET est_supprime = 1,
            date_suppression = datetime('now'),
            date_suppression_definitive = datetime('now', '+2 months')
      WHERE id = ?`,
  ).run(future);

  const aPurger = db
    .prepare(
      "SELECT id FROM documents WHERE est_supprime = 1 AND date_suppression_definitive <= datetime('now')",
    )
    .all()
    .map((ligne) => ligne.id);
  assert.deepEqual(aPurger, [echue]);

  // La purge physique d'une ligne de la corbeille est possible.
  assert.doesNotThrow(() => db.prepare("DELETE FROM documents WHERE id = ?").run(echue));
});

// ---------------------------------------------------------------------------
// 8. Liaison de paramètres : un contenu hostile reste une donnée
// ---------------------------------------------------------------------------

test("un nom de rôle hostile est stocké littéralement (requête préparée)", (t) => {
  const db = creerBase();
  t.after(() => db.close());

  const nomHostile = "ROLE'); DROP TABLE roles; --";
  db.prepare("INSERT INTO roles (nom) VALUES (?)").run(nomHostile);

  assert.equal(db.prepare("SELECT nom FROM roles WHERE nom = ?").get(nomHostile).nom, nomHostile);
  assert.ok(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'roles'").get(),
    "la table roles doit toujours exister",
  );
});
