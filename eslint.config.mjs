import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Configuration ESLint du projet d'archivage.
// Les dossiers techniques et les caches locaux sont ignorés : ils ne contiennent
// pas de code source et certains sont inaccessibles dans l'environnement local.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    // Valeurs par défaut d'eslint-config-next
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Caches et dossiers locaux (voir .gitignore)
    "node_modules/**",
    ".npm-cache/**",
    ".tmp/**",
    ".venv/**",
    ".pip-cache/**",
    ".wrangler/**",
    ".dsh-pdf-reader/**",
    ".scaffold/**",
  ]),
]);

export default eslintConfig;
