/**
 * Renommer ou clore un dossier virtuel.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbUpdate, dbInsert } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }
  if (!(await hasPermission(user, "folders.manage"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!id) return NextResponse.json({ error: "Dossier invalide" }, { status: 400 });

  let body: { nom?: string; description?: string; statut?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const current = await dbGet<{ id: number; nom: string }>("dossiers", "id", id);
  if (!current) return NextResponse.json({ error: "Dossier introuvable" }, { status: 404 });

  const changes: Record<string, string | null> = {};
  if (typeof body.nom === "string") {
    const nom = body.nom.trim();
    if (!nom) return NextResponse.json({ error: "Le nom du dossier est requis" }, { status: 400 });
    changes.nom = nom;
  }
  if (typeof body.description === "string") {
    changes.description = body.description.trim() || null;
  }
  if (body.statut !== undefined) {
    if (body.statut !== "EN_COURS" && body.statut !== "CLOS") {
      return NextResponse.json({ error: "Statut invalide" }, { status: 400 });
    }
    changes.statut = body.statut;
  }
  if (Object.keys(changes).length === 0) {
    return NextResponse.json({ error: "Rien a modifier" }, { status: 400 });
  }

  try {
    await dbUpdate("dossiers", { id: { $eq: id } }, changes);
    await dbInsert("journal_audit", {
      action: "folders.update",
      details: `Dossier ${id} mis a jour`,
      utilisateur_id: user.id,
    });
    return NextResponse.json({ id, ...changes });
  } catch (err) {
    console.error("Erreur dossier:", err);
    return NextResponse.json({ error: "Erreur lors de la mise a jour" }, { status: 500 });
  }
}
