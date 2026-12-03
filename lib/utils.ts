/**
 * Utilitaire de fusion de classes CSS.
 *
 * Le paquet `cn` (publié par shadcn/ui) remplace l'ancien couple
 * `clsx` + `tailwind-merge` : il fusionne les classes Tailwind conflictuelles
 * en conservant la dernière valeur. On le ré-exporte ici pour que l'alias
 * `@/lib/utils` déclaré dans `components.json` reste valide — c'est le chemin
 * que le CLI shadcn/ui utilise lorsqu'il ajoute un nouveau composant.
 *
 * Ne pas réimplémenter la fusion à la main : conserver une implémentation
 * unique évite les divergences de comportement entre composants.
 */
export { cn } from "cn";
