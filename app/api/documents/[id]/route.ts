/**
 * Modification des métadonnées, ou mise à la corbeille.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbUpdate, dbInsert, dbGet } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { canSeeDocument } from "@/lib/access";
import type { Document } from "@/lib/supabase-db";

async function requireUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return null;
  return user;
}

function plusDeuxMois(from: Date): string {
  const date = new Date(from.getTime());
  date.setMonth(date.getMonth() + 2);
  return date.toISOString();
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });

  const { id: idStr } = await params;
  const docId = Number(idStr);
  if (!docId || Number.isNaN(docId)) {
    return NextResponse.json({ error: "ID invalide" }, { status: 400 });
  }

  let body: { action?: string; est_supprime?: boolean | number; titre?: string; description?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const doc = await dbGet<Document>("documents", "id", docId);
  if (!doc) return NextResponse.json({ error: "Document non trouve" }, { status: 404 });
  if (!(await canSeeDocument(user, doc))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const wantsDelete = body.action === "delete" || body.est_supprime === true || body.est_supprime === 1;

  if (wantsDelete) {
    if (!(await hasPermission(user, "documents.delete"))) {
      return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
    }
    if (Number(doc.est_supprime) === 1) {
      return NextResponse.json({ error: "Document deja en corbeille" }, { status: 400 });
    }

    const now = new Date();
    try {
      await dbUpdate("documents", { id: { $eq: docId } }, {
        est_supprime: 1,
        date_suppression: now.toISOString(),
        date_suppression_definitive: plusDeuxMois(now),
      });
      await dbInsert("journal_audit", {
        action: "documents.delete",
        details: `Document mis en corbeille : ${docId} - ${doc.titre}`,
        utilisateur_id: user.id,
      });
      return NextResponse.json({ success: true });
    } catch (err) {
      console.error("Erreur suppression logique:", err);
      return NextResponse.json({ error: "Erreur lors de la suppression" }, { status: 500 });
    }
  }

  if (!(await hasPermission(user, "documents.update"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.titre === "string" && body.titre.trim()) updates.titre = body.titre.trim();
  if (typeof body.description === "string") updates.description = body.description.trim() || null;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Aucune donnee a modifier" }, { status: 400 });
  }

  try {
    const updated = await dbUpdate("documents", { id: { $eq: docId } }, updates);
    await dbInsert("journal_audit", {
      action: "documents.update",
      details: `Document modifie : ${docId}`,
      utilisateur_id: user.id,
    });
    return NextResponse.json(updated[0] ?? { success: true });
  } catch (err) {
    console.error("Erreur modification document:", err);
    return NextResponse.json({ error: "Erreur lors de la modification" }, { status: 500 });
  }
}
