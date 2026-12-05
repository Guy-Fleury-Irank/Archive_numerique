/**
 * Droits de lecture des documents.
 *
 * Sans la permission `documents.read_confidential`, un agent ne voit que
 * les documents publics internes et ceux qu'il a lui-même archivés.
 * L'administrateur technique n'a aucune de ces permissions : il ne voit rien.
 */

import { hasPermission, type AuthUser } from "./session";
import { dbQuery } from "./supabase-db";

export interface ScopedQuery {
  allowed: boolean;
  filter: Record<string, unknown>;
  or?: string;
}

/**
 * Retire les caractères qui casseraient un filtre PostgREST.
 */
export function sanitizeSearchTerm(value: string): string {
  return value.replace(/[*%,()\\]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Fragment `or` PostgREST limitant la lecture au périmètre de l'agent.
 * `deleted` choisit la corbeille (1) ou l'archive active (0).
 */
export async function documentScope(user: AuthUser, deleted: 0 | 1): Promise<ScopedQuery> {
  const [read, secret] = await Promise.all([
    hasPermission(user, "documents.read"),
    hasPermission(user, "documents.read_confidential"),
  ]);
  if (!read && !secret) return { allowed: false, filter: {} };

  const filter: Record<string, unknown> = { est_supprime: { $eq: deleted } };
  if (!secret) {
    return {
      allowed: true,
      filter,
      or: `(niveau_confidentialite.eq.PUBLIC_INTERNE,archive_par.eq.${Number(user.id)})`,
    };
  }
  return { allowed: true, filter };
}

/**
 * Vrai si cet agent a le droit de voir ce document précis.
 */
export async function canSeeDocument(
  user: AuthUser,
  doc: { niveau_confidentialite: string; archive_par: number | null }
): Promise<boolean> {
  if (await hasPermission(user, "documents.read_confidential")) return true;
  if (!(await hasPermission(user, "documents.read"))) return false;
  if (doc.niveau_confidentialite === "PUBLIC_INTERNE") return true;
  return Number(doc.archive_par) === Number(user.id);
}

/**
 * Ajoute le nom lisible de la personne qui a archivé le document.
 */
export async function withOwners<T extends { archive_par: number | null }>(
  rows: T[]
): Promise<(T & { proprietaire: string | null })[]> {
  const ids = [
    ...new Set(
      rows
        .map((row) => (row.archive_par == null ? null : Number(row.archive_par)))
        .filter((id): id is number => id != null && !Number.isNaN(id))
    ),
  ];
  const names = new Map<number, string>();
  if (ids.length > 0) {
    const users = await dbQuery<{ id: number; nom: string; prenom: string }>("utilisateurs", {
      columns: "id,nom,prenom",
      filter: { id: { $in: ids } },
    });
    for (const person of users) {
      names.set(Number(person.id), `${person.prenom} ${person.nom}`.trim());
    }
  }
  return rows.map((row) => ({
    ...row,
    proprietaire:
      row.archive_par == null ? null : (names.get(Number(row.archive_par)) ?? null),
  }));
}
