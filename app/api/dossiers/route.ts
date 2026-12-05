/**
 * Dossiers virtuels. Un document peut n'appartenir à aucun dossier.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbInsert } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

async function requireUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return null;
  return user;
}

export async function GET(request: NextRequest) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });

  const canRead =
    (await hasPermission(user, "documents.read")) ||
    (await hasPermission(user, "documents.read_confidential")) ||
    (await hasPermission(user, "folders.manage"));
  if (!canRead) return NextResponse.json([]);

  try {
    const dossiers = await dbQuery("dossiers", {
      columns: "id,nom,description,statut,date_creation",
      order: "nom.asc",
    });
    return NextResponse.json(dossiers);
  } catch (err) {
    console.error("Erreur dossiers:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  if (!(await hasPermission(user, "folders.manage"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: { nom?: string; description?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const nom = body.nom?.trim() ?? "";
  if (!nom) return NextResponse.json({ error: "Le nom du dossier est requis" }, { status: 400 });

  try {
    const created = await dbInsert("dossiers", {
      nom,
      description: body.description?.trim() || null,
      cree_par: user.id,
      statut: "EN_COURS",
    });
    await dbInsert("journal_audit", {
      action: "folders.create",
      details: `Dossier cree : ${nom}`,
      utilisateur_id: user.id,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("Erreur creation dossier:", err);
    return NextResponse.json({ error: "Erreur lors de la creation" }, { status: 500 });
  }
}
