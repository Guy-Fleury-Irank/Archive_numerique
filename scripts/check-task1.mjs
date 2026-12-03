/**
 * Vérification automatique de la Tâche 1
 * (« Initialisation du projet Next.js, Tailwind, shadcn/ui, Wrangler »).
 *
 * Usage : node scripts/check-task1.mjs
 * Le script sort avec le code 0 si tous les contrôles passent, 1 sinon.
 * Il n'écrit aucun fichier : il se contente de lire le dépôt.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const racine = process.cwd();

/** Résultat des contrôles : { libelle, ok, detail }. */
const resultats = [];

/**
 * Enregistre le résultat d'un contrôle.
 * @param {string} libelle Description lisible du contrôle.
 * @param {boolean} ok Vrai si le contrôle passe.
 * @param {string} [detail] Précision affichée en cas d'échec.
 */
function verifier(libelle, ok, detail = "") {
  resultats.push({ libelle, ok, detail });
}

/** Indique si un fichier (ou dossier) existe à la racine du dépôt. */
function existe(chemin) {
  return existsSync(join(racine, chemin));
}

/** Lit un fichier texte du dépôt, ou renvoie une chaîne vide s'il est absent. */
function lire(chemin) {
  const absolu = join(racine, chemin);
  return existsSync(absolu) ? readFileSync(absolu, "utf8") : "";
}

/** Liste récursivement les fichiers portant une extension donnée. */
function fichiersAvecExtension(dossier, extension, acc = []) {
  if (!existsSync(dossier)) return acc;
  for (const entree of readdirSync(dossier)) {
    // On ignore les dossiers volumineux et techniques.
    if (["node_modules", ".next", ".npm-cache", ".venv", ".tmp", ".wrangler"].includes(entree)) {
      continue;
    }
    const chemin = join(dossier, entree);
    const infos = statSync(chemin);
    if (infos.isDirectory()) {
      fichiersAvecExtension(chemin, extension, acc);
    } else if (entree.toLowerCase().endsWith(extension)) {
      acc.push(relative(racine, chemin));
    }
  }
  return acc;
}

// --- 1. Squelette Next.js (App Router, TypeScript, Tailwind) ---------------
const paquet = lire("package.json");
let manifeste = {};
try {
  manifeste = JSON.parse(paquet);
} catch {
  manifeste = {};
}

verifier(
  "package.json déclare Next.js, React et Tailwind CSS",
  Boolean(manifeste.dependencies?.next) &&
    Boolean(manifeste.dependencies?.react) &&
    Boolean(manifeste.devDependencies?.tailwindcss),
  "dépendances next / react / tailwindcss manquantes",
);

verifier(
  "package.json expose les scripts dev, build et start",
  Boolean(manifeste.scripts?.dev) &&
    Boolean(manifeste.scripts?.build) &&
    Boolean(manifeste.scripts?.start),
  "scripts npm dev / build / start manquants",
);

verifier(
  "App Router présent (app/layout.tsx, app/page.tsx, app/globals.css)",
  existe("app/layout.tsx") && existe("app/page.tsx") && existe("app/globals.css"),
  "un des fichiers de app/ est absent",
);

verifier(
  "TypeScript configuré (tsconfig.json + next-env.d.ts)",
  existe("tsconfig.json") && existe("next-env.d.ts"),
  "configuration TypeScript incomplète",
);

verifier(
  "Tailwind CSS v4 configuré (import dans globals.css et plugin Turbopack)",
  lire("app/globals.css").includes('@import "tailwindcss"') &&
    lire("next.config.ts").includes("@tailwindcss/turbopack"),
  "Tailwind CSS n'est pas branché correctement",
);

// --- 2. shadcn/ui ----------------------------------------------------------
verifier("shadcn/ui initialisé (components.json)", existe("components.json"), "components.json absent");

const composantsAttendus = [
  "button",
  "card",
  "input",
  "table",
  "badge",
  "alert-dialog",
  "dropdown-menu",
  "sonner",
];
const composantsManquants = composantsAttendus.filter(
  (nom) => !existe(join("components", "ui", `${nom}.tsx`)),
);
verifier(
  "Primitives shadcn/ui installées (" + composantsAttendus.join(", ") + ")",
  composantsManquants.length === 0,
  "composants manquants : " + composantsManquants.join(", "),
);

// --- 3. Charte graphique et police ----------------------------------------
const styles = lire("app/globals.css").toLowerCase();
verifier(
  "app/globals.css définit les couleurs de la charte en variables CSS",
  styles.includes("--primary") &&
    styles.includes("--background") &&
    styles.includes("--foreground") &&
    styles.includes("--muted-foreground") &&
    styles.includes("--success") &&
    styles.includes("--warning"),
  "variables de charte (primary / background / foreground / success / warning) incomplètes",
);

verifier(
  "Palette conforme aux guidelines (bleu profond, slate-50, slate-900, emerald, amber)",
  styles.includes("hsl(220 70% 50%)") &&
    styles.includes("hsl(210 40% 98%)") &&
    styles.includes("hsl(222 47% 11%)") &&
    styles.includes("hsl(160 84% 30%)") &&
    styles.includes("hsl(32 95% 40%)"),
  "une des couleurs de la charte est absente de globals.css",
);

const mise_en_page = lire("app/layout.tsx");
verifier(
  "Police Geist (ou Inter) chargée via next/font",
  /from "next\/font\/google"/.test(mise_en_page) &&
    /(Geist|Inter)/.test(mise_en_page) &&
    mise_en_page.includes("--font-geist-sans"),
  "la police Geist/Inter n'est pas chargée dans app/layout.tsx",
);

// --- 4. Environnement local (.npmrc, .gitignore) --------------------------
verifier(
  ".npmrc fixe un cache npm local",
  /^\s*cache\s*=\s*\.npm-cache\s*$/m.test(lire(".npmrc")),
  "la ligne « cache=.npm-cache » est absente de .npmrc",
);

const ignores = lire(".gitignore");
const entreesAttendues = [
  ".venv/",
  ".npm-cache/",
  ".tmp/",
  ".pip-cache/",
  ".next/",
  "node_modules",
  ".wrangler/",
  ".dsh-pdf-reader/",
];
const entreesManquantes = entreesAttendues.filter((entree) => !ignores.includes(entree));
verifier(
  ".gitignore couvre les dossiers locaux exigés",
  entreesManquantes.length === 0,
  "entrées manquantes : " + entreesManquantes.join(", "),
);

// --- 5. Configuration Cloudflare (Wrangler) -------------------------------
const fichierWrangler = existe("wrangler.jsonc")
  ? "wrangler.jsonc"
  : existe("wrangler.toml")
    ? "wrangler.toml"
    : null;
verifier(
  "Configuration Wrangler présente",
  fichierWrangler !== null,
  "ni wrangler.jsonc ni wrangler.toml n'est présent",
);

const wrangler = fichierWrangler ? lire(fichierWrangler) : "";
verifier(
  "Binding D1 nommé DB déclaré",
  /"binding"\s*:\s*"DB"/.test(wrangler) || /binding\s*=\s*"DB"/.test(wrangler),
  "binding D1 « DB » introuvable",
);
verifier(
  "Binding R2 nommé BUCKET déclaré",
  /"binding"\s*:\s*"BUCKET"/.test(wrangler) || /binding\s*=\s*"BUCKET"/.test(wrangler),
  "binding R2 « BUCKET » introuvable",
);
// Un identifiant D1 est un UUID : on vérifie qu'il n'y a que des UUID factices
// (composés uniquement de zéros), donc aucun identifiant réel.
const uuidTrouves = wrangler.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [];
const uuidReels = uuidTrouves.filter((uuid) => !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(uuid));
verifier(
  "Aucun identifiant Cloudflare réel versionné (valeurs d'exemple uniquement)",
  uuidTrouves.length > 0 && uuidReels.length === 0,
  uuidReels.length > 0
    ? "identifiants suspects : " + uuidReels.join(", ")
    : "aucune valeur d'exemple commentée trouvée",
);

// --- 6. Périmètre SQL : le schéma vit dans migrations/ (Tâche 2) -----------
// Les contrôles historiques « aucun fichier .sql » et « migrations/ absent »
// n'étaient valables que pour la Tâche 1. Depuis la Tâche 2, le schéma D1 vit
// légitimement dans migrations/ : on vérifie donc que les scripts SQL restent
// cantonnés à ce dossier et que les migrations sont nommément numérotées.
const dossierMigrations = join(racine, "migrations");
const fichiersMigrations = existe("migrations")
  ? readdirSync(dossierMigrations)
      .filter((nom) => statSync(join(dossierMigrations, nom)).isFile())
      .sort()
  : [];
verifier(
  "Les fichiers de migrations/ sont numérotés (ex. 0001_init_schema.sql)",
  fichiersMigrations.every((nom) => /^\d{4}_[a-z0-9_]+\.sql$/i.test(nom)),
  "noms non conformes : " + fichiersMigrations.join(", "),
);

const sqlHorsMigrations = fichiersAvecExtension(racine, ".sql").filter(
  (fichier) => !fichier.replaceAll("\\", "/").startsWith("migrations/"),
);
verifier(
  "Aucun script .sql en dehors du dossier migrations/",
  sqlHorsMigrations.length === 0,
  "fichiers trouvés : " + sqlHorsMigrations.join(", "),
);

// --- 7. Documentation de démarrage ---------------------------------------
const installation = lire(join("docs", "setup.md"));
verifier(
  "docs/setup.md explique le démarrage du projet",
  installation.includes("npm.cmd run dev") || installation.includes("npm run dev"),
  "les commandes de démarrage ne sont pas documentées",
);
verifier(
  "docs/setup.md explique le remplacement des identifiants Cloudflare",
  /database_id/.test(installation) && /wrangler/i.test(installation),
  "la procédure de remplacement des identifiants Cloudflare est absente",
);

// --- 8. Absence de secrets évidents dans les fichiers versionnés ----------
const fichiersSensibles = ["wrangler.jsonc", "wrangler.toml", ".npmrc", "package.json"].filter(
  (fichier) => existe(fichier),
);
const secretsTrouves = fichiersSensibles.filter((fichier) =>
  /(api[_-]?key|secret[_-]?key|bearer\s+[a-z0-9]{16,}|client_secret\s*[:=])/i.test(lire(fichier)),
);
verifier(
  "Aucun secret évident dans les fichiers de configuration",
  secretsTrouves.length === 0,
  "fichiers suspects : " + secretsTrouves.join(", "),
);

// --- Rapport final --------------------------------------------------------
let echecs = 0;
for (const { libelle, ok, detail } of resultats) {
  if (ok) {
    console.log(`OK   ${libelle}`);
  } else {
    echecs += 1;
    console.log(`ECHEC ${libelle}${detail ? ` — ${detail}` : ""}`);
  }
}

console.log("");
if (echecs === 0) {
  console.log(`Tâche 1 : ${resultats.length} contrôles réussis.`);
  process.exit(0);
} else {
  console.log(`Tâche 1 : ${echecs} contrôle(s) en échec sur ${resultats.length}.`);
  process.exit(1);
}
