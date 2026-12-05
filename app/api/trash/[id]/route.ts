/**
 * Restauration ou suppression définitive d'un document en corbeille.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbUpdate, dbDelete, dbInsert, type Document } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { canSeeDocument } from "@/lib/access";
import { removeStorageObject } from "@/lib/storage";

async function requireUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return null;
  return user;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  if (!(await hasPermission(user, "trash.restore"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const { id: idStr } = await params;
  const docId = Number(idStr);
  if (!docId || Number.isNaN(docId)) {
    return NextResponse.json({ error: "ID invalide" }, { status: 400 });
  }

  let body: { action?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }
  if (body.action !== "restore") {
    return NextResponse.json({ error: "Action non supportee" }, { status: 400 });
  }

  const doc = await dbGet<Document>("documents", "id", docId);
  if (!doc || Number(doc.est_supprime) !== 1) {
    return NextResponse.json({ error: "Document non trouve ou pas en corbeille" }, { status: 404 });
  }
  if (!(await canSeeDocument(user, doc))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  try {
    await dbUpdate("documents", { id: { $eq: docId } }, {
      est_supprime: 0,
      date_suppression: null,
      date_suppression_definitive: null,
    });
    await dbInsert("journal_audit", {
      action: "trash.restore",
      details: `Document restaure : ${docId} - ${doc.titre}`,
      utilisateur_id: user.id,
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Erreur restauration:", err);
    return NextResponse.json({ error: "Erreur lors de la restauration" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  if (!(await hasPermission(user, "trash.restore"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const { id: idStr } = await params;
  const docId = Number(idStr);
  if (!docId || Number.isNaN(docId)) {
    return NextResponse.json({ error: "ID invalide" }, { status: 400 });
  }

  const doc = await dbGet<Document>("documents", "id", docId);
  if (!doc || Number(doc.est_supprime) !== 1) {
    return NextResponse.json({ error: "Document non trouve ou pas en corbeille" }, { status: 404 });
  }
  if (!(await canSeeDocument(user, doc))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  try {
    if (doc.chemin_fichier) await removeStorageObject(doc.chemin_fichier);
    await dbDelete("documents", { id: { $eq: docId } });
    await dbInsert("journal_audit", {
      action: "trash.permanent_delete",
      details: `Document supprime definitivement : ${docId} - ${doc.titre}`,
      utilisateur_id: user.id,
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Erreur suppression permanente:", err);
    return NextResponse.json({ error: "Erreur lors de la suppression permanente" }, { status: 500 });
  }
}
