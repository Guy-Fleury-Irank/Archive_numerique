/**
 * Tests QA indépendants — sécurité, configuration et règles UI/UX.
 *
 * Lancement : node --test tests/
 *
 * Ces tests sont purement statiques : ils lisent les fichiers du dépôt et
 * vérifient des règles objectives (requêtes préparées, absence de secrets,
 * couverture du .gitignore, cohérence shadcn/ui et charte CSS). Aucune
 * dépendance externe, aucun accès réseau.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Dossiers de code de production analysés (le dossier tests/ est exclu). */
const DOSSIERS_SOURCE = ["app", "lib", "components", "scripts", "migrations"];

/** Extensions de code analysées. */
const EXTENSIONS_CODE = new Set([".ts", ".tsx", ".js", ".mjs", ".mts", ".sql"]);

/**
 * Liste récursivement les fichiers d'un dossier.
 * @param {string} dossier Chemin absolu du dossier.
 * @returns {string[]} Chemins absolus des fichiers.
 */
function listerFichiers(dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = join(dossier, entree.name);
    return entree.isDirectory() ? listerFichiers(chemin) : [chemin];
  });
}

/** Fichiers de code de production avec leur contenu. */
const FICHIERS_SOURCE = DOSSIERS_SOURCE.flatMap((dossier) =>
  listerFichiers(join(RACINE, dossier)),
)
  .filter((chemin) => EXTENSIONS_CODE.has(extname(chemin)))
  .map((chemin) => ({
    chemin: relative(RACINE, chemin).replaceAll("\\", "/"),
    contenu: readFileSync(chemin, "utf8"),
  }));

/** Lit un fichier du dépôt. */
function lire(chemin) {
  return readFileSync(join(RACINE, chemin), "utf8");
}

/**
 * Renvoie les occurrences d'une expression avec leur numéro de ligne.
 * @param {string} contenu Contenu du fichier.
 * @param {RegExp} expression Expression recherchée (sans drapeau global).
 * @returns {number[]} Numéros de ligne (1-based).
 */
function lignesCorrespondantes(contenu, expression) {
  const drapeauGlobal = new RegExp(expression.source, `${expression.flags.replace("g", "")}g`);
  const lignes = [];
  for (const correspondance of contenu.matchAll(drapeauGlobal)) {
    lignes.push(contenu.slice(0, correspondance.index).split("\n").length);
  }
  return lignes;
}

// ---------------------------------------------------------------------------
// 1. Requêtes préparées : aucune concaténation de SQL
// ---------------------------------------------------------------------------

test("aucune requête SQL n'est construite par concaténation ou interpolation", () => {
  // Motifs prohibés : prepare("..." + variable), prepare(`...${variable}`), etc.
  const motifsProhibes = [
    /\b(?:prepare|exec)\s*\(\s*`[^`]*\$\{/,
    /\b(?:prepare|exec)\s*\(\s*["'][^"']*["']\s*\+/,
    /\b(?:prepare|exec)\s*\(\s*[A-Za-z_$][\w$]*\s*\+/,
    /\b(?:prepare|exec)\s*\(\s*`\s*["']\s*\+/,
  ];

  const infractions = [];
  for (const { chemin, contenu } of FICHIERS_SOURCE) {
    for (const motif of motifsProhibes) {
      for (const ligne of lignesCorrespondantes(contenu, motif)) {
        infractions.push(`${chemin}:${ligne}`);
      }
    }
  }
  assert.deepEqual(infractions, [], `concaténation SQL détectée : ${infractions.join(", ")}`);
});

test("les scripts n'exécutent que des requêtes préparées ou la migration statique", () => {
  const scripts = FICHIERS_SOURCE.filter((fichier) => fichier.chemin.startsWith("scripts/"));

  for (const { chemin, contenu } of scripts) {
    // `db.exec(sqlMigration)` est la seule exécution directe autorisée : elle
    // charge un fichier SQL statique, jamais une chaîne construite à la volée.
    for (const ligne of lignesCorrespondantes(contenu, /\.exec\s*\(/)) {
      const extrait = contenu.split("\n")[ligne - 1];
      assert.match(
        extrait,
        /\.exec\s*\(\s*sqlMigration\s*\)/,
        `${chemin}:${ligne} — exécution SQL directe non statique`,
      );
    }

    // Tout script qui manipule réellement du SQL doit passer par prepare().
    if (/\b(?:SELECT|INSERT|UPDATE|DELETE)\b/.test(contenu)) {
      assert.match(contenu, /\.prepare\(/, `${chemin} exécute du SQL sans requête préparée`);
    }
  }
});

// ---------------------------------------------------------------------------
// 2. Absence de secrets en dur
// ---------------------------------------------------------------------------

test("aucun secret ou identifiant en dur n'est présent dans le dépôt", () => {
  const motifsSecrets = [
    /\bAKIA[0-9A-Z]{16}\b/, // clé AWS
    /\bgh[pousr]_[A-Za-z0-9]{20,}\b/, // jeton GitHub
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, // clé privée
    /\b(?:api[_-]?key|secret[_-]?key|client[_-]?secret|access[_-]?token|bearer)\b\s*[:=]\s*["'][^"']{8,}["']/i,
    /\b(?:mot_de_passe|password)\s*[:=]\s*["'][^"']{6,}["']/i,
  ];

  // Fichiers de configuration et de documentation également concernés.
  const fichiersComplementaires = [
    "package.json",
    "wrangler.jsonc",
    ".npmrc",
    "next.config.ts",
    "tsconfig.json",
    "README.md",
  ].filter((chemin) => existsSync(join(RACINE, chemin)));

  const fichiers = [
    ...FICHIERS_SOURCE,
    ...fichiersComplementaires.map((chemin) => ({
      chemin,
      contenu: lire(chemin),
    })),
  ];

  const infractions = [];
  for (const { chemin, contenu } of fichiers) {
    for (const motif of motifsSecrets) {
      for (const ligne of lignesCorrespondantes(contenu, motif)) {
        infractions.push(`${chemin}:${ligne}`);
      }
    }
  }
  assert.deepEqual(infractions, [], `secret potentiel détecté : ${infractions.join(", ")}`);
});

test("aucun fichier .env réel n'est versionné (seul .env.example est autorisé)", () => {
  const env = readdirSync(RACINE).filter(
    (nom) => nom.startsWith(".env") && nom !== ".env.example",
  );
  assert.deepEqual(env, [], `fichiers d'environnement présents : ${env.join(", ")}`);
});

test("wrangler.jsonc ne contient que des identifiants Cloudflare factices", () => {
  const wrangler = lire("wrangler.jsonc");
  const uuid = wrangler.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
  );
  assert.ok(uuid && uuid.length > 0, "aucun database_id d'exemple trouvé");
  for (const valeur of uuid) {
    assert.match(
      valeur,
      /^0{8}-0{4}-0{4}-0{4}-0{12}$/,
      `identifiant Cloudflare réel potentiellement versionné : ${valeur}`,
    );
  }
});

// ---------------------------------------------------------------------------
// 3. Hygiène du dépôt (.gitignore, .npmrc)
// ---------------------------------------------------------------------------

test(".gitignore couvre les artefacts locaux, secrets et caches", () => {
  const ignores = lire(".gitignore");
  const entrees = [
    "node_modules",
    ".next/",
    ".venv/",
    ".npm-cache/",
    ".tmp/",
    ".pip-cache/",
    ".wrangler/",
    ".env",
  ];
  const manquantes = entrees.filter((entree) => !ignores.includes(entree));
  assert.deepEqual(manquantes, [], `entrées absentes du .gitignore : ${manquantes.join(", ")}`);
});

test(".npmrc garde le cache npm dans le projet", () => {
  const npmrc = lire(".npmrc");
  assert.match(npmrc, /^\s*cache\s*=\s*\.npm-cache\s*$/m);
});

// ---------------------------------------------------------------------------
// 4. Cohérence de la configuration shadcn/ui et de la charte
// ---------------------------------------------------------------------------

test("components.json est cohérent avec l'arborescence du projet", () => {
  const configuration = JSON.parse(lire("components.json"));
  assert.equal(configuration.tailwind.cssVariables, true);
  assert.equal(configuration.rsc, true);
  assert.equal(configuration.tsx, true);
  assert.equal(configuration.iconLibrary, "lucide");
  assert.ok(
    existsSync(join(RACINE, configuration.tailwind.css)),
    `feuille de style introuvable : ${configuration.tailwind.css}`,
  );

  // L'alias "@/x" correspond à "<racine>/x" (tsconfig : "@/*" -> "./*").
  const cheminAlias = (alias) => join(RACINE, alias.replace(/^@\//, ""));
  assert.ok(
    existsSync(cheminAlias(configuration.aliases.ui)),
    `alias ui introuvable : ${configuration.aliases.ui}`,
  );
  assert.ok(
    existsSync(`${cheminAlias(configuration.aliases.utils)}.ts`),
    `alias utils introuvable : ${configuration.aliases.utils}`,
  );
  assert.ok(
    existsSync(cheminAlias(configuration.aliases.components)),
    `alias components introuvable : ${configuration.aliases.components}`,
  );
});

test("les primitives shadcn/ui exigées par la Tâche 1 sont installées", () => {
  const primitives = [
    "button",
    "card",
    "input",
    "table",
    "badge",
    "alert-dialog",
    "dropdown-menu",
    "sonner",
  ];
  for (const primitive of primitives) {
    const chemin = join(RACINE, "components", "ui", `${primitive}.tsx`);
    assert.ok(existsSync(chemin), `primitive manquante : ${primitive}.tsx`);
    assert.match(
      readFileSync(chemin, "utf8"),
      /export\s*\{|export\s+(?:default\s+)?function|export\s+const/,
      `${primitive}.tsx n'exporte aucun composant`,
    );
  }
});

test("la charte est définie en variables CSS et exposée à Tailwind", () => {
  const styles = lire("app/globals.css");
  const variables = [
    "--primary",
    "--primary-foreground",
    "--background",
    "--foreground",
    "--muted-foreground",
    "--destructive",
    "--success",
    "--warning",
    "--border",
    "--ring",
  ];
  for (const variable of variables) {
    assert.match(styles, new RegExp(`${variable}\\s*:`), `variable CSS manquante : ${variable}`);
  }
  assert.match(styles, /@theme\s+inline\s*\{/, "bloc @theme inline absent");
  assert.match(styles, /--color-primary:\s*var\(--primary\)/, "couleur primaire non exposée");
});

test("le mode sombre n'est pas activé (aucune préférence système ni classe .dark)", () => {
  const styles = lire("app/globals.css");
  assert.doesNotMatch(
    styles,
    /@media\s*\(prefers-color-scheme:\s*dark\)/i,
    "media query de mode sombre détectée",
  );

  for (const { chemin, contenu } of FICHIERS_SOURCE) {
    for (const ligne of lignesCorrespondantes(contenu, /classList\.(?:add|toggle)\(\s*["']dark["']/)) {
      assert.fail(`${chemin}:${ligne} active la classe .dark`);
    }
    for (const ligne of lignesCorrespondantes(contenu, /<html[^>]*className=["'][^"']*\bdark\b/)) {
      assert.fail(`${chemin}:${ligne} applique la classe .dark au document`);
    }
  }

  const miseEnPage = lire("app/layout.tsx");
  assert.doesNotMatch(miseEnPage, /next-themes|ThemeProvider/, "aucun fournisseur de thème sombre attendu");
});

test("aucun Floating Action Button (FAB) n'est utilisé", () => {
  const infractions = [];
  for (const { chemin, contenu } of FICHIERS_SOURCE) {
    // Un FAB combine typiquement position fixe + ancrage bas-droite.
    for (const ligne of lignesCorrespondantes(contenu, /fixed[^"'`]*bottom-[^"'`]*right-/)) {
      infractions.push(`${chemin}:${ligne}`);
    }
  }
  assert.deepEqual(infractions, [], `FAB détecté : ${infractions.join(", ")}`);
});

test("aucune couleur hexadécimale codée en dur dans les composants ou les pages", () => {
  const infractions = [];
  for (const { chemin, contenu } of FICHIERS_SOURCE) {
    if (!chemin.startsWith("app/") && !chemin.startsWith("components/") && !chemin.startsWith("lib/")) {
      continue;
    }
    for (const ligne of lignesCorrespondantes(contenu, /#[0-9a-fA-F]{3,8}\b/)) {
      infractions.push(`${chemin}:${ligne}`);
    }
  }
  assert.deepEqual(infractions, [], `couleurs codées en dur : ${infractions.join(", ")}`);
});

test("les pages utilisent les primitives shadcn/ui et des classes Tailwind", () => {
  const page = lire("app/page.tsx");
  assert.match(page, /from "@\/components\/ui\//, "app/page.tsx n'importe pas de primitive shadcn/ui");
  assert.match(page, /className=/, "app/page.tsx n'utilise pas Tailwind");
  assert.doesNotMatch(page, /<button[\s>]/, "bouton HTML brut au lieu de la primitive Button");
});

test("les fichiers applicatifs sont commentés en français", () => {
  const fichiers = ["app/page.tsx", "app/layout.tsx", "app/globals.css", "lib/utils.ts", "next.config.ts"];
  for (const chemin of fichiers) {
    const contenu = lire(chemin);
    // Présence d'un commentaire (// ou /*) et d'un texte accentué français :
    // contrôle volontairement simple, l'audit manuel du rapport fait le reste.
    assert.match(contenu, /(?:\/\/|\/\*)/, `${chemin} ne contient aucun commentaire`);
    assert.match(
      contenu,
      /[àâçéèêëîïôûùüÿœ]/i,
      `${chemin} ne contient aucun texte accentué (commentaires probablement non français)`,
    );
  }
});
