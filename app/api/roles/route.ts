/**
 * Route API — Gestion des roles et permissions (/api/roles).
 *
 * GET : liste des roles avec permissions associees.
 * POST : creation d'un nouveau role avec permissions.
 * Requiert une session valide + permission roles.manage.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbQuery, dbInsert, dbUpdate, dbDelete } from "@/lib/supabase-db";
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
    const roles = await dbQuery<{
      id: number;
      nom: string;
      description: string | null;
      est_systeme: number;
      actif: number;
    }>("roles", { order: "nom.asc" });
    const permissions = await dbQuery<{ id: number; code: string; libelle: string; categorie: string }>(
      "permissions",
      { order: "categorie.asc" }
    );
    const rolePermissions = await dbQuery<{ role_id: number; permission_id: number }>("role_permissions", {});
    const users = await dbQuery<{ role_id: number }>("utilisateurs", { columns: "role_id" });

    const result = roles.map((role) => {
      const perms = rolePermissions
        .filter((rp) => Number(rp.role_id) === Number(role.id))
        .map((rp) => permissions.find((p) => Number(p.id) === Number(rp.permission_id)))
        .filter((perm): perm is { id: number; code: string; libelle: string; categorie: string } => Boolean(perm))
        .map((perm) => ({ id: perm.id, code: perm.code, libelle: perm.libelle }));

      return {
        ...role,
        utilisateur_count: users.filter((u) => Number(u.role_id) === Number(role.id)).length,
        permissions: perms,
      };
    });

    return NextResponse.json({
      roles: result,
      permissions: permissions.map((p) => ({ id: p.id, code: p.code, libelle: p.libelle, categorie: p.categorie })),
    });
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

/**
 * Met à jour la description et les permissions d'un rôle déjà créé.
 * Un rôle système garde ses permissions d'origine.
 */
export async function PATCH(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const user = await getAuthenticatedUser(sessionCookie);
  if (!user || user.actif !== 1) {
    return NextResponse.json({ error: "Utilisateur non authentifie" }, { status: 401 });
  }
  if (!(await hasPermission(user, "roles.manage"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: { id?: number; description?: string; permissions?: string[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const roleId = Number(body.id);
  if (!roleId) return NextResponse.json({ error: "Role invalide" }, { status: 400 });

  const roles = await dbQuery<{ id: number; est_systeme: number }>("roles", {
    columns: "id,est_systeme",
    filter: { id: { $eq: roleId } },
    limit: 1,
  });
  const role = roles[0];
  if (!role) return NextResponse.json({ error: "Role introuvable" }, { status: 404 });

  try {
    await dbUpdate("roles", { id: { $eq: roleId } }, {
      description: body.description?.trim() || null,
    });

    if (Number(role.est_systeme) === 1) {
      return NextResponse.json({ ok: true, permissions_conservees: true });
    }

    const allPerms = await dbQuery<{ id: number; code: string }>("permissions", { columns: "id,code" });
    const permMap = new Map(allPerms.map((p) => [p.code, p.id]));
    const wanted = [...new Set(body.permissions ?? [])].filter((code) => permMap.has(code));

    await dbDelete("role_permissions", { role_id: { $eq: roleId } });
    for (const code of wanted) {
      await dbInsert("role_permissions", {
        role_id: roleId,
        permission_id: permMap.get(code),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erreur maj role:", err);
    return NextResponse.json({ error: "Erreur lors de la mise a jour" }, { status: 500 });
  }
}
