/**
 * Route API — Gestion des roles et permissions (/api/roles).
 *
 * GET : liste des roles avec permissions associees.
 * POST : creation d'un nouveau role avec permissions.
 * Requiert une session valide + permission roles.manage.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbQuery, dbInsert } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";

// ============================================================================
// GET — Liste des roles
// ============================================================================

export async function GET(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const user = await getAuthenticatedUser(sessionCookie);
  if (!user || user.actif !== 1) {
    return NextResponse.json({ error: "Utilisateur non authentifie" }, { status: 401 });
  }

  if (!await hasPermission(user, "roles.manage")) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  try {
    const roles = await dbQuery("roles", {});
    const permissions = await dbQuery("permissions", {});
    const rolePermissions = await dbQuery("role_permissions", {});

    // Associer les permissions a chaque role
    const result = roles.map((role: any) => {
      const perms = rolePermissions
        .filter((rp: any) => rp.role_id === role.id)
        .map((rp: any) => {
          const perm = permissions.find((p: any) => p.id === rp.permission_id);
          return perm ? { id: perm.id, code: perm.code, libelle: perm.libelle } : null;
        })
        .filter(Boolean);

      return {
        ...role,
        permissions: perms,
      };
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Erreur liste roles:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

// ============================================================================
// POST — Création d'un rôle
// ============================================================================

export async function POST(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const user = await getAuthenticatedUser(sessionCookie);
  if (!user || user.actif !== 1) {
    return NextResponse.json({ error: "Utilisateur non authentifie" }, { status: 401 });
  }

  if (!await hasPermission(user, "roles.manage")) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: {
    nom: string;
    description?: string;
    permissions?: string[];
  };

  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  if (!body.nom) {
    return NextResponse.json({ error: "Le nom du role est requis" }, { status: 400 });
  }

  try {
    // Creer le role
    const newRole = await dbInsert("roles", {
      nom: body.nom,
      description: body.description ?? null,
      est_systeme: 0,
      actif: 1,
    });

    // Associer les permissions si specifiees
    if (body.permissions && Array.isArray(body.permissions)) {
      const allPerms = await dbQuery<{ id: number; code: string }>("permissions", {});
      const permMap = new Map(allPerms.map((p: any) => [p.code, p.id]));

      for (const code of body.permissions) {
        const permId = permMap.get(code);
        if (permId) {
          await dbInsert("role_permissions", {
            role_id: (newRole as any).id,
            permission_id: permId,
          });
        }
      }
    }

    return NextResponse.json(newRole, { status: 201 });
  } catch (err) {
    console.error("Erreur creation role:", err);
    return NextResponse.json({ error: "Erreur lors de la creation" }, { status: 500 });
  }
}
