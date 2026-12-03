#!/usr/bin/env node
/**
 * Validateur du schéma D1 — Tâche 2.
 *
 * Usage : node scripts/validate-schema.mjs
 *
 * Le script exécute `migrations/0001_init_schema.sql` dans une base SQLite en
 * mémoire (`node:sqlite`, DatabaseSync), puis vérifie point par point :
 *   1. la présence de toutes les tables attendues ;
 *   2. la déclaration des clés étrangères (et la nullabilité de dossier_id) ;
 *   3. la malléabilité du modèle de rôles (rôle personnalisé + attribution) ;
 *   4. le rejet des valeurs invalides par les contraintes CHECK ;
 *   5. l'acceptation d'un document sans dossier et le rejet d'un dossier
 *      inexistant ;
 *   6. les données initiales (6 rôles système, permissions rattachées) ;
 *   7. les index de recherche et de corbeille ;
 *   8. l'unicité insensible à la casse des emails.
 *
 * Toutes les requêtes sont préparées (paramètres liés, aucune concaténation de
 * SQL dynamique). Code de sortie : 0 si tous les contrôles passent, 1 sinon.
 */

import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

// ---------------------------------------------------------------------------
// Localisation de la migration
// ---------------------------------------------------------------------------
const racineProjet = join(dirname(fileURLToPath(import.meta.url)), "..");
const cheminMigration = join(racineProjet, "migrations", "0001_init_schema.sql");

let sqlMigration;
try {
  sqlMigration = readFileSync(cheminMigration, "utf8");
} catch {
  console.error(`ECHEC Impossible de lire la migration : ${relative(racineProjet, cheminMigration)}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Base en mémoire et exécution de la migration
// ---------------------------------------------------------------------------
const db = new DatabaseSync(":memory:");

try {
  db.exec(sqlMigration);
} catch (erreur) {
  console.error("ECHEC La migration n'a pas pu être exécutée :");
  console.error(`  ${erreur instanceof Error ? erreur.message : String(erreur)}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Petite infrastructure de contrôles
// ---------------------------------------------------------------------------
/** Résultats des contrôles : { libelle, ok, detail }. */
const resultats = [];

/**
 * Exécute un contrôle et enregistre son résultat.
 * @param {string} libelle Description lisible du contrôle.
 * @param {() => string} controle Fonction de contrôle ; renvoie un détail lisible.
 */
function verifier(libelle, controle) {
  try {
    const detail = controle();
    resultats.push({ libelle, ok: true, detail });
  } catch (erreur) {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    resultats.push({ libelle, ok: false, detail: message });
  }
}

/**
 * Vérifie qu'une opération SQL est rejetée par SQLite.
 * @param {() => void} operation Opération censée échouer.
 * @returns {string} Message d'erreur renvoyé par SQLite.
 */
function attendreRejet(operation) {
  try {
    operation();
  } catch (erreur) {
    return erreur instanceof Error ? erreur.message : String(erreur);
  }
  throw new Error("l'opération a été acceptée alors qu'elle devait être rejetée");
}

/** Vérifie qu'une requête renvoie au moins une ligne, sinon lève une erreur. */
function exigerLigne(sql, parametres, message) {
  const ligne = db.prepare(sql).get(...parametres);
  if (!ligne) {
    throw new Error(message);
  }
  return ligne;
}

// ---------------------------------------------------------------------------
// 1. Tables attendues
// ---------------------------------------------------------------------------
const tablesAttendues = [
  "roles",
  "permissions",
  "role_permissions",
  "utilisateurs",
  "dossiers",
  "documents",
  "journal_audit",
  "sauvegardes",
];

for (const table of tablesAttendues) {
  verifier(`Table « ${table} » présente`, () => {
    // Requête préparée : le nom de table est passé en paramètre.
    exigerLigne(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
      [table],
      `la table « ${table} » est absente du schéma`,
    );
    return "table créée";
  });
}

// ---------------------------------------------------------------------------
// 2. Clés étrangères déclarées
// ---------------------------------------------------------------------------
/**
 * Contrôle une relation déclarée par `PRAGMA foreign_key_list`.
 * La fonction table `pragma_foreign_key_list` accepte un paramètre lié, ce qui
 * évite toute concaténation de SQL.
 * @param {string} table Table porteuse de la clé.
 * @param {string} colonne Colonne locale.
 * @param {string} tableCible Table référencée.
 * @param {string} colonneCible Colonne référencée.
 * @param {string} [suppression] Action ON DELETE attendue.
 */
function verifierCleEtrangere(table, colonne, tableCible, colonneCible, suppression) {
  const libelle = `Clé étrangère ${table}.${colonne} → ${tableCible}.${colonneCible}`;
  verifier(libelle, () => {
    const relations = db
      .prepare(
        'SELECT "table" AS table_cible, "from" AS colonne_locale, "to" AS colonne_cible, on_delete FROM pragma_foreign_key_list(?)',
      )
      .all(table);
    const relation = relations.find(
      (ligne) => ligne.colonne_locale === colonne && ligne.table_cible === tableCible,
    );
    if (!relation) {
      throw new Error(`relation absente de ${table}`);
    }
    if (relation.colonne_cible !== colonneCible) {
      throw new Error(`la relation cible ${relation.colonne_cible} au lieu de ${colonneCible}`);
    }
    if (suppression && relation.on_delete !== suppression) {
      throw new Error(`ON DELETE vaut « ${relation.on_delete} » au lieu de « ${suppression} »`);
    }
    return `déclarée${suppression ? ` (ON DELETE ${suppression})` : ""}`;
  });
}

verifierCleEtrangere("utilisateurs", "role_id", "roles", "id", "RESTRICT");
verifierCleEtrangere("role_permissions", "role_id", "roles", "id", "CASCADE");
verifierCleEtrangere("role_permissions", "permission_id", "permissions", "id", "CASCADE");
verifierCleEtrangere("documents", "dossier_id", "dossiers", "id", "SET NULL");
verifierCleEtrangere("journal_audit", "utilisateur_id", "utilisateurs", "id", "SET NULL");
verifierCleEtrangere("sauvegardes", "utilisateur_id", "utilisateurs", "id", "SET NULL");

verifier("documents.dossier_id est NULLABLE (document sans dossier)", () => {
  const colonne = exigerLigne(
    'SELECT name, "notnull" AS non_nullable FROM pragma_table_info(?) WHERE name = ?',
    ["documents", "dossier_id"],
    "la colonne documents.dossier_id est absente",
  );
  if (colonne.non_nullable !== 0) {
    throw new Error("documents.dossier_id est déclarée NOT NULL");
  }
  return "NULL autorisé";
});

// ---------------------------------------------------------------------------
// 3. Malléabilité des rôles : un rôle personnalisé est créable et attribuable
// ---------------------------------------------------------------------------
let idRolePersonnalise;
verifier("Un rôle PERSONNALISÉ peut être créé sans migration", () => {
  const insertion = db
    .prepare("INSERT INTO roles (nom, description, est_systeme, actif) VALUES (?, ?, 0, 1)")
    .run("ARCHIVISTE_PERSONNALISE", "Rôle créé par l'administrateur dans le cadre du test.");
  idRolePersonnalise = Number(insertion.lastInsertRowid);
  const role = exigerLigne(
    "SELECT nom, est_systeme FROM roles WHERE id = ?",
    [idRolePersonnalise],
    "le rôle personnalisé est introuvable après insertion",
  );
  if (role.est_systeme !== 0) {
    throw new Error("le rôle personnalisé est marqué comme rôle système");
  }
  return `« ${role.nom} » inséré (id ${idRolePersonnalise}, est_systeme = 0)`;
});

verifier("Le rôle personnalisé peut être attribué à un utilisateur", () => {
  const insertion = db
    .prepare(
      "INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role_id) VALUES (?, ?, ?, ?, ?)",
    )
    .run("Ntibantunganya", "Jean", "archiviste.test@ambassade.bi", "empreinte-factice", idRolePersonnalise);
  const ligne = exigerLigne(
    `SELECT u.email, r.nom AS role
     FROM utilisateurs AS u
     JOIN roles AS r ON r.id = u.role_id
     WHERE u.id = ?`,
    [Number(insertion.lastInsertRowid)],
    "l'utilisateur rattaché au rôle personnalisé est introuvable",
  );
  return `${ligne.email} possède le rôle « ${ligne.role} »`;
});

// ---------------------------------------------------------------------------
// 4. Contraintes CHECK sur les valeurs fermées du rapport
// ---------------------------------------------------------------------------
/** Insère un document de test avec les valeurs fournies. */
function insererDocument({ titre, typeDocument = "PDF", niveau = "PUBLIC_INTERNE", dossierId = null }) {
  return db
    .prepare(
      `INSERT INTO documents (titre, date_document, type_document, chemin_fichier, niveau_confidentialite, dossier_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(titre, "2024-01-15", typeDocument, `documents/${titre}.pdf`, niveau, dossierId);
}

verifier("type_document invalide rejeté par CHECK (ex. AUDIO)", () => {
  const message = attendreRejet(() => insererDocument({ titre: "Type invalide", typeDocument: "AUDIO" }));
  return `rejeté : ${message}`;
});

verifier("niveau_confidentialite invalide rejeté par CHECK (ex. TOP_SECRET)", () => {
  const message = attendreRejet(() =>
    insererDocument({ titre: "Niveau invalide", niveau: "TOP_SECRET" }),
  );
  return `rejeté : ${message}`;
});

verifier("statut_dossier invalide rejeté par CHECK (ex. ARCHIVE)", () => {
  const message = attendreRejet(() =>
    db.prepare("INSERT INTO dossiers (nom, statut) VALUES (?, ?)").run("Dossier invalide", "ARCHIVE"),
  );
  return `rejeté : ${message}`;
});

// ---------------------------------------------------------------------------
// 5. Intégrité référentielle des dossiers
// ---------------------------------------------------------------------------
verifier("Un document SANS dossier est accepté", () => {
  const insertion = insererDocument({ titre: "Note verbale sans dossier" });
  const ligne = exigerLigne(
    "SELECT id, dossier_id FROM documents WHERE id = ?",
    [Number(insertion.lastInsertRowid)],
    "le document sans dossier est introuvable",
  );
  if (ligne.dossier_id !== null) {
    throw new Error("dossier_id devrait être NULL");
  }
  return `document ${ligne.id} créé avec dossier_id = NULL`;
});

verifier("Un document ne peut PAS référencer un dossier inexistant", () => {
  const message = attendreRejet(() =>
    insererDocument({ titre: "Document rattaché à un dossier fantôme", dossierId: 999999 }),
  );
  return `rejeté : ${message}`;
});

// ---------------------------------------------------------------------------
// 5 bis. Cohérence de la corbeille (contrainte de table)
// ---------------------------------------------------------------------------
/** Crée un document actif et renvoie son identifiant. */
function creerDocumentActif(titre) {
  const insertion = insererDocument({ titre });
  return Number(insertion.lastInsertRowid);
}

verifier("Corbeille : est_supprime = 1 sans dates rejeté par CHECK", () => {
  const id = creerDocumentActif("Corbeille incohérente (sans dates)");
  const message = attendreRejet(() =>
    db.prepare("UPDATE documents SET est_supprime = 1 WHERE id = ?").run(id),
  );
  return `rejeté : ${message}`;
});

verifier("Corbeille : document actif avec une date de suppression rejeté", () => {
  const id = creerDocumentActif("Corbeille incohérente (actif daté)");
  const message = attendreRejet(() =>
    db
      .prepare("UPDATE documents SET date_suppression = datetime('now') WHERE id = ?")
      .run(id),
  );
  return `rejeté : ${message}`;
});

verifier("Corbeille : mise en corbeille puis restauration cohérentes acceptées", () => {
  const id = creerDocumentActif("Document mis à la corbeille puis restauré");
  db.prepare(
    `UPDATE documents
        SET est_supprime = 1,
            date_suppression = datetime('now'),
            date_suppression_definitive = datetime('now', '+2 months')
      WHERE id = ?`,
  ).run(id);
  const supprime = exigerLigne(
    "SELECT est_supprime, date_suppression, date_suppression_definitive FROM documents WHERE id = ?",
    [id],
    "le document mis à la corbeille est introuvable",
  );
  if (supprime.est_supprime !== 1 || supprime.date_suppression === null) {
    throw new Error("la mise à la corbeille n'a pas été enregistrée");
  }
  db.prepare(
    `UPDATE documents
        SET est_supprime = 0, date_suppression = NULL, date_suppression_definitive = NULL
      WHERE id = ?`,
  ).run(id);
  const restaure = exigerLigne(
    "SELECT est_supprime, date_suppression, date_suppression_definitive FROM documents WHERE id = ?",
    [id],
    "le document restauré est introuvable",
  );
  if (
    restaure.est_supprime !== 0 ||
    restaure.date_suppression !== null ||
    restaure.date_suppression_definitive !== null
  ) {
    throw new Error("la restauration n'a pas remis les dates à NULL");
  }
  return "aller-retour corbeille/restauration validé";
});

// ---------------------------------------------------------------------------
// 6. Données initiales
// ---------------------------------------------------------------------------
verifier("Les 6 rôles du rapport sont insérés comme rôles système", () => {
  const attendus = [
    "ADMINISTRATEUR",
    "AMBASSADEUR",
    "ATTACHE",
    "CONSEILLER",
    "SECRETAIRE",
    "SECRETAIRE_INTERPRETE",
  ];
  const lignes = db.prepare("SELECT nom FROM roles WHERE est_systeme = 1 ORDER BY nom").all();
  const noms = lignes.map((ligne) => ligne.nom);
  const attendusTries = [...attendus].sort();
  if (JSON.stringify(noms) !== JSON.stringify(attendusTries)) {
    throw new Error(`rôles trouvés : ${noms.join(", ")}`);
  }
  return noms.join(", ");
});

verifier("Chaque rôle système possède au moins une permission", () => {
  const lignes = db
    .prepare(
      `SELECT r.nom AS role, COUNT(rp.permission_id) AS nombre
       FROM roles AS r
       LEFT JOIN role_permissions AS rp ON rp.role_id = r.id
       WHERE r.est_systeme = 1
       GROUP BY r.id
       ORDER BY r.nom`,
    )
    .all();
  const sansPermission = lignes.filter((ligne) => ligne.nombre === 0).map((ligne) => ligne.role);
  if (sansPermission.length > 0) {
    throw new Error(`rôles sans permission : ${sansPermission.join(", ")}`);
  }
  return lignes.map((ligne) => `${ligne.role} (${ligne.nombre})`).join(", ");
});

verifier("Catalogue de permissions de base non vide et relié aux rôles", () => {
  const permissions = db.prepare("SELECT COUNT(*) AS nombre FROM permissions").get();
  const associations = db.prepare("SELECT COUNT(*) AS nombre FROM role_permissions").get();
  if (permissions.nombre === 0 || associations.nombre === 0) {
    throw new Error("permissions ou role_permissions est vide");
  }
  return `${permissions.nombre} permissions, ${associations.nombre} associations`;
});

// ---------------------------------------------------------------------------
// 6 bis. Matrice de permissions (rapport de stage : cloisonnement du confidentiel)
// ---------------------------------------------------------------------------
/**
 * Renvoie la liste triée des codes de permission d'un rôle système.
 * @param {string} nom Nom du rôle.
 * @returns {string[]} Codes de permission.
 */
function permissionsDuRole(nom) {
  return db
    .prepare(
      `SELECT p.code
       FROM role_permissions AS rp
       JOIN permissions AS p ON p.id = rp.permission_id
       JOIN roles AS r ON r.id = rp.role_id
       WHERE r.nom = ?
       ORDER BY p.code`,
    )
    .all(nom)
    .map((ligne) => ligne.code);
}

/**
 * Vérifie l'absence d'une permission pour un rôle.
 * @param {string} role Nom du rôle.
 * @param {string} code Code de permission interdit.
 * @returns {string} Détail lisible.
 */
function exigerAbsencePermission(role, code) {
  const codes = permissionsDuRole(role);
  if (codes.includes(code)) {
    throw new Error(`${role} possède à tort « ${code} » : ${codes.join(", ")}`);
  }
  return `${role} n'a pas « ${code} » (${codes.length} permissions)`;
}

verifier("Matrice : CONSEILLER n'a PAS l'accès confidentiel", () =>
  exigerAbsencePermission("CONSEILLER", "documents.read_confidential"),
);

verifier("Matrice : ATTACHE n'a PAS l'accès confidentiel", () =>
  exigerAbsencePermission("ATTACHE", "documents.read_confidential"),
);

verifier("Matrice : ADMINISTRATEUR n'a PAS l'accès confidentiel", () =>
  exigerAbsencePermission("ADMINISTRATEUR", "documents.read_confidential"),
);

verifier("Matrice : AMBASSADEUR possède l'accès confidentiel", () => {
  const codes = permissionsDuRole("AMBASSADEUR");
  if (!codes.includes("documents.read_confidential")) {
    throw new Error("AMBASSADEUR devrait posséder « documents.read_confidential »");
  }
  return `AMBASSADEUR possède « documents.read_confidential » (${codes.length} permissions)`;
});

verifier("Matrice : ADMINISTRATEUR limité à son périmètre technique", () => {
  const codes = permissionsDuRole("ADMINISTRATEUR");
  const attendus = ["audit.read", "backups.manage", "roles.manage", "users.manage"];
  if (JSON.stringify(codes) !== JSON.stringify(attendus)) {
    throw new Error(`permissions trouvées : ${codes.join(", ")}`);
  }
  return attendus.join(", ");
});

verifier("Matrice : CONSEILLER et ATTACHE conservent la lecture publique", () => {
  for (const role of ["CONSEILLER", "ATTACHE"]) {
    const codes = permissionsDuRole(role);
    if (!codes.includes("documents.read") || !codes.includes("documents.upload")) {
      throw new Error(`${role} devrait conserver documents.read et documents.upload`);
    }
  }
  return "lecture publique et dépôt conservés";
});

// ---------------------------------------------------------------------------
// 7. Index de recherche et de corbeille
// ---------------------------------------------------------------------------
/**
 * Renvoie l'ensemble des colonnes indexées d'une table, en interrogeant
 * `pragma_index_list` puis `pragma_index_info` (paramètres liés).
 * @param {string} table Nom de la table.
 * @returns {Set<string>} Colonnes couvertes par au moins un index.
 */
function colonnesIndexees(table) {
  const colonnes = new Set();
  const index = db.prepare("SELECT name FROM pragma_index_list(?)").all(table);
  for (const { name } of index) {
    const details = db.prepare("SELECT name FROM pragma_index_info(?)").all(name);
    for (const { name: colonne } of details) {
      colonnes.add(colonne);
    }
  }
  return colonnes;
}

verifier("Index de recherche sur documents (titre, type, confidentialité, date, dossier)", () => {
  const colonnes = colonnesIndexees("documents");
  const attendues = [
    "titre",
    "type_document",
    "niveau_confidentialite",
    "date_document",
    "dossier_id",
  ];
  const manquantes = attendues.filter((colonne) => !colonnes.has(colonne));
  if (manquantes.length > 0) {
    throw new Error(`colonnes non indexées : ${manquantes.join(", ")}`);
  }
  return attendues.join(", ");
});

verifier("Index de corbeille sur est_supprime et la date de purge", () => {
  const colonnes = colonnesIndexees("documents");
  if (!colonnes.has("est_supprime")) {
    throw new Error("est_supprime n'est pas indexée");
  }
  if (!colonnes.has("date_suppression_definitive")) {
    throw new Error("date_suppression_definitive n'est pas indexée");
  }
  return "est_supprime + date_suppression_definitive indexés";
});

verifier("Colonnes de corbeille présentes sur documents", () => {
  const colonnes = db
    .prepare('SELECT name FROM pragma_table_info(?)')
    .all("documents")
    .map((ligne) => ligne.name);
  const attendues = ["est_supprime", "date_suppression", "date_suppression_definitive"];
  const manquantes = attendues.filter((colonne) => !colonnes.includes(colonne));
  if (manquantes.length > 0) {
    throw new Error(`colonnes absentes : ${manquantes.join(", ")}`);
  }
  return attendues.join(", ");
});

verifier("Index unique sur utilisateurs.email (unicité insensible à la casse)", () => {
  // La contrainte UNIQUE crée un index automatique : on le retrouve en
  // parcourant tous les index de la table (avec leurs colonnes et leur classement).
  const index = db
    .prepare('SELECT name, "unique" AS est_unique FROM pragma_index_list(?)')
    .all("utilisateurs");
  for (const { name, est_unique } of index) {
    const details = db.prepare("SELECT name, coll FROM pragma_index_xinfo(?)").all(name);
    const colonneEmail = details.find((colonne) => colonne.name === "email");
    if (colonneEmail && est_unique === 1) {
      return `index unique « ${name} » (classement ${colonneEmail.coll})`;
    }
  }
  throw new Error("aucun index unique ne couvre utilisateurs.email");
});

verifier("Index sur role_permissions (permission_id)", () => {
  const colonnes = colonnesIndexees("role_permissions");
  if (!colonnes.has("permission_id")) {
    throw new Error("permission_id n'est pas indexée");
  }
  return "permission_id indexé";
});

// ---------------------------------------------------------------------------
// 8. Unicité des emails insensible à la casse
// ---------------------------------------------------------------------------
verifier("Email insensible à la casse : doublon rejeté", () => {
  const idRole = db.prepare("SELECT id FROM roles WHERE nom = ?").get("SECRETAIRE").id;
  db.prepare(
    "INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role_id) VALUES (?, ?, ?, ?, ?)",
  ).run("Ndayishimiye", "Alice", "doublon@ambassade.bi", "empreinte-factice", idRole);
  const message = attendreRejet(() =>
    db
      .prepare(
        "INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role_id) VALUES (?, ?, ?, ?, ?)",
      )
      .run("Ndayishimiye", "Alice", "DOUBLON@AMBASSADE.BI", "empreinte-factice", idRole),
  );
  return `rejeté : ${message}`;
});

// ---------------------------------------------------------------------------
// 9. Contraintes de forme de la migration
// ---------------------------------------------------------------------------
verifier("Aucun BEGIN / COMMIT explicite dans la migration (règle D1)", () => {
  if (/^\s*(BEGIN|COMMIT|ROLLBACK)\b/im.test(sqlMigration)) {
    throw new Error("la migration contient une transaction explicite");
  }
  return "aucune transaction explicite";
});

verifier("PRAGMA foreign_keys = ON en tête de migration", () => {
  const position = sqlMigration.search(/PRAGMA\s+foreign_keys\s*=\s*ON/i);
  if (position < 0) {
    throw new Error("PRAGMA foreign_keys = ON est absent");
  }
  const contenuAvant = sqlMigration.slice(0, position);
  if (/CREATE\s+TABLE/i.test(contenuAvant)) {
    throw new Error("le PRAGMA doit précéder les CREATE TABLE");
  }
  return "PRAGMA présent avant les tables";
});

verifier("Clés étrangères actives dans la connexion de test", () => {
  const pragma = db.prepare("PRAGMA foreign_keys").get();
  if (!pragma || pragma.foreign_keys !== 1) {
    throw new Error("PRAGMA foreign_keys ne renvoie pas 1");
  }
  return "PRAGMA foreign_keys = 1";
});

// ---------------------------------------------------------------------------
// Récapitulatif
// ---------------------------------------------------------------------------
console.log(`Migration testée : ${relative(racineProjet, cheminMigration)}`);
console.log(`Base de test     : SQLite en mémoire (node:sqlite)\n`);

let echecs = 0;
for (const { libelle, ok, detail } of resultats) {
  if (ok) {
    console.log(`OK    ${libelle} — ${detail}`);
  } else {
    echecs += 1;
    console.log(`ECHEC ${libelle} — ${detail}`);
  }
}

console.log("");
if (echecs === 0) {
  console.log(`Tâche 2 : ${resultats.length} contrôles réussis.`);
  process.exit(0);
} else {
  console.log(`Tâche 2 : ${echecs} contrôle(s) en échec sur ${resultats.length}.`);
  process.exit(1);
}
