/**
 * Route API — Modifie les metadonnees d'un document (/api/documents/[id]).
 *
 * PATCH : modification des metadonnees ou suppression logique (corbeille).
 * Requiert une session valide.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbUpdate, dbInsert, dbGet } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const payload = await verifyToken(sessionCookie);
  if (!payload) {
    return NextResponse.json({ error: "Session invalide" }, { status: 401 });
  }

  const user = await getAuthenticatedUser(sessionCookie);
  if (!user || user.actif !== 1) {
    return NextResponse.json({ error: "Utilisateur non authentifie" }, { status: 401 });
  }

  const { id: idStr } = await params;
  const docId = Number(idStr);
  if (!docId || isNaN(docId)) {
    return NextResponse.json({ error: "ID invalide" }, { status: 400 });
  }

  let body: { action?: string; titre?: string; description?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  // Suppression logique (corbeille)
  if (body.action === "delete") {
    if (!await hasPermission(user, "documents.delete")) {
      return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
    }

    // Verifier que le document existe
    const doc = await dbGet("documents", "id", docId);
    if (!doc) {
      return NextResponse.json({ error: "Document non trouve" }, { status: 404 });
    }
    if (doc.est_supprime === 1) {
      return NextResponse.json({ error: "Document deja en corbeille" }, { status: 400 });
    }

    const now = new Date();
    const suppressionDate = now.toISOString().split(".")[0].replace("T", " ");
    const definitiveDate = new Date(now.getTime() + 2 * 30 * 24 * 60 * 60 * 1000);
    const definitiveDateStr = definitiveDate.toISOString().split(".")[0].replace("T", " ");

    try {
      await dbUpdate("documents", { id: { $eq: docId } }, {
        est_supprime: 1,
        date_suppression: suppressionDate,
        date_suppression_definitive: definitiveDateStr,
      });

      await dbInsert("journal_audit", {
        action: "documents.delete",
        details: `Document mis en corbeille : ${docId} - ${doc.titre}`,
        utilisateur_id: user.id,
      });

      return NextResponse.json({ success: true });
    } catch {
      return NextResponse.json({ error: "Erreur lors de la suppression" }, { status: 500 });
    }
  }

  // Modification des metadonnees
  if (!await hasPermission(user, "documents.update")) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  try {
    const updates: Record<string, unknown> = {};
    if (body.titre !== undefined) updates.titre = body.titre;
    if (body.description !== undefined) updates.description = body.description;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "Aucune donnee a modifier" }, { status: 400 });
    }

    const updated = await dbUpdate("documents", { id: { $eq: docId } }, {
      ...updates,
      date_maj: new Date().toISOString().split(".")[0].replace("T", " "),
    });

    await dbInsert("journal_audit", {
      action: "documents.update",
      details: `Document modifie : ${docId}`,
      utilisateur_id: user.id,
    });

    return NextResponse.json(updated[0] ?? true);
  } catch {
    return NextResponse.json({ error: "Erreur lors de la modification" }, { status: 500 });
  }
}
