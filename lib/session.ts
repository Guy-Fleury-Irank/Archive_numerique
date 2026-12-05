/**
 * Utilitaires de session côté serveur.
 *
 * Extrait et vérifie le token JWT depuis le cookie de la requête.
 * Récupère ensuite les données complètes de l'utilisateur depuis Supabase.
 */

import { verifyToken } from "./jwt";
import { dbGet, dbQuery } from "./supabase-db";

/**
 * Utilisateur complet : données de session + données métier Supabase.
 */
export interface AuthUser {
  id: number;
  email: string;
  nom: string;
  prenom: string;
  name: string;
  role_id: number;
  role_nom: string;
  actif: number;
}

/**
 * Récupère l'utilisateur authentifié depuis le cookie de session.
 *
 * @param sessionCookie — valeur du cookie `auth_session`
 * @returns utilisateur authentifié ou `null`
 */
export async function getAuthenticatedUser(
  sessionCookie: string | null
): Promise<AuthUser | null> {
  if (!sessionCookie) return null;

  const payload = await verifyToken(sessionCookie);
  if (!payload) return null;

  // Requête via PostgREST : JOIN utilisateurs + roles
  // On utilise une vue ou une requête RPC, mais ici on fait deux appels séparés
  try {
    const user = await dbGet<AuthUser>("utilisateurs", "id", payload.sub);
    if (!user) return null;

    const role = await dbGet<{ nom: string }>("roles", "id", user.role_id);
    if (!role) return null;

    const row = user as AuthUser & { mot_de_passe?: string };
    return {
      id: Number(row.id),
      email: row.email,
      nom: row.nom,
      prenom: row.prenom,
      name: `${row.nom} ${row.prenom}`,
      role_id: Number(row.role_id),
      role_nom: role.nom,
      actif: Number(row.actif),
    };
  } catch {
    return null;
  }
}

/**
 * Récupère la liste des permissions d'un rôle donné.
 *
 * @param role_id — ID du rôle
 * @returns tableau des codes de permission
 */
export async function getRolePermissions(role_id: number): Promise<string[]> {
  try {
    // On récupère role_permissions avec les codes de permissions via une jointure
    const rows = await dbQuery<{ permission_id: number; permissions?: { code?: string } }>(
      "role_permissions",
      {
        columns: "permission_id,permissions(code)",
        filter: { role_id: { $eq: role_id } },
      }
    );

    // La réponse de PostgREST pour les jointures est structurée différemment
    // Adaptation : on fait une requête RPC ou on utilise des colonnes multiples
    if (rows.length > 0) {
      // Vérifier si c'est une jointure imbriquée
      const first = rows[0];
      if ("permissions" in first && typeof first.permissions === "object" && first.permissions !== null) {
        return rows.map((r) => (r as any).permissions.code);
      }
    }

    // Fallback : requête simple pour chaque permission
    const allRows = await dbQuery<{ permission_id: number }>("role_permissions", {
      filter: { role_id: { $eq: role_id } },
    });

    const codes: string[] = [];
    for (const rp of allRows) {
      const perm = await dbGet<{ code: string }>("permissions", "id", rp.permission_id);
      if (perm) codes.push(perm.code);
    }
    return codes;
  } catch (err) {
    console.error(`getRolePermissions error [${role_id}]:`, err);
    return [];
  }
}

/**
 * Vérifie si l'utilisateur a une permission donnée.
 *
 * @param user — utilisateur authentifié
 * @param permission — code de permission à vérifier
 * @returns `true` si l'utilisateur a la permission
 */
export async function hasPermission(user: AuthUser, permission: string): Promise<boolean> {
  try {
    const perms = await getRolePermissions(user.role_id);
    return perms.includes(permission);
  } catch {
    return false;
  }
}
