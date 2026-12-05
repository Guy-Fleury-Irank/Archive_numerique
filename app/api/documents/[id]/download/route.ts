/**
 * Téléchargement d'un fichier archivé.
 * Le seau n'est pas public : le fichier transite par cette route.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbGet, type Document } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { canSeeDocument } from "@/lib/access";
import { downloadStorageObject } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const { id: idStr } = await params;
  const docId = Number(idStr);
  if (!docId || Number.isNaN(docId)) {
    return NextResponse.json({ error: "ID invalide" }, { status: 400 });
  }

  const doc = await dbGet<Document>("documents", "id", docId);
  if (!doc) return NextResponse.json({ error: "Document non trouve" }, { status: 404 });

  if (Number(doc.est_supprime) === 1) {
    const canTrash =
      (await hasPermission(user, "trash.restore")) ||
      (await hasPermission(user, "documents.delete"));
    if (!canTrash) return NextResponse.json({ error: "Document non trouve" }, { status: 404 });
  }

  if (!(await canSeeDocument(user, doc))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const file = await downloadStorageObject(doc.chemin_fichier);
  if (!file) return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });

  const ext = doc.chemin_fichier.split(".").pop() ?? "bin";
  const filename = `${doc.titre.replace(/[^\w.\- ()àâçéèêëîïôûùüÿœ]+/gi, "_").slice(0, 80)}.${ext}`;

  return new NextResponse(file.bytes, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
