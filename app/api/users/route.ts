/**
 * Route API — Gestion des utilisateurs (/api/users).
 *
 * GET : liste des utilisateurs avec roles.
 * POST : creation d'un nouvel utilisateur.
 * Requiert une session valide + permission users.manage.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { hashPassword } from "@/lib/auth";
import { dbQuery, dbInsert, dbUpdate } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";

// ============================================================================
// GET — Liste des utilisateurs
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

  if (!await hasPermission(user, "users.manage")) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  try {
    const users = await dbQuery("utilisateurs", {
      columns: "id, nom, prenom, email, role_id, actif, date_creation",
      filter: {},
    });

    // Joindre les roles
    const roles = await dbQuery<{ id: number; nom: string }>("roles", {});
    const roleMap = new Map(roles.map(r => [r.id, r.nom]));

    return NextResponse.json(users.map((u: any) => ({
      ...u,
      role_nom: roleMap.get(u.role_id) ?? "Inconnu",
    })));
  } catch (err) {
    console.error("Erreur liste utilisateurs:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

// ============================================================================
// POST — Création utilisateur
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

  if (!await hasPermission(user, "users.manage")) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: {
    nom: string;
    prenom: string;
    email: string;
    mot_de_passe: string;
    role_id: number;
  };

  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  if (!body.nom || !body.prenom || !body.email || !body.mot_de_passe || !body.role_id) {
    return NextResponse.json({ error: "Champs requis manquants" }, { status: 400 });
  }

  // Verifier que l'email n'existe pas deja
  const existing = await dbQuery<{ id: number }>("utilisateurs", {
    columns: "id",
    filter: { email: { $ilike: body.email.trim() } },
    limit: 1,
  });
  if (existing.length > 0) {
    return NextResponse.json({ error: "Cet email est deja utilise" }, { status: 409 });
  }

  // Hasher le mot de passe
  const hashedPassword = await hashPassword(body.mot_de_passe);

  try {
    const newUser = await dbInsert("utilisateurs", {
      nom: body.nom,
      prenom: body.prenom,
      email: body.email,
      mot_de_passe: hashedPassword,
      role_id: Number(body.role_id),
      actif: 1,
    });

    if (newUser && typeof newUser === "object") {
      delete (newUser as { mot_de_passe?: string }).mot_de_passe;
    }
    return NextResponse.json(newUser, { status: 201 });
  } catch (err) {
    console.error("Erreur creation utilisateur:", err);
    return NextResponse.json({ error: "Erreur lors de la creation" }, { status: 500 });
  }
}

/**
 * Change le rôle ou l'état actif d'un compte. On ne peut pas se désactiver soi-même.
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
  if (!(await hasPermission(user, "users.manage"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: { id?: number; role_id?: number; actif?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const id = Number(body.id);
  const roleId = Number(body.role_id);
  const actif = Number(body.actif) === 1 ? 1 : 0;
  if (!id || !roleId) {
    return NextResponse.json({ error: "Compte ou role invalide" }, { status: 400 });
  }
  if (id === Number(user.id) && actif === 0) {
    return NextResponse.json({ error: "Vous ne pouvez pas desactiver votre propre compte" }, { status: 400 });
  }

  const roles = await dbQuery<{ id: number }>("roles", {
    columns: "id",
    filter: { id: { $eq: roleId } },
    limit: 1,
  });
  if (!roles[0]) return NextResponse.json({ error: "Role introuvable" }, { status: 404 });

  try {
    await dbUpdate("utilisateurs", { id: { $eq: id } }, { role_id: roleId, actif });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erreur maj utilisateur:", err);
    return NextResponse.json({ error: "Erreur lors de la mise a jour" }, { status: 500 });
  }
}
