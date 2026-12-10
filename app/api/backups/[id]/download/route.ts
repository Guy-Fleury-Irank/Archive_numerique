/**
 * Télécharge le fichier ZIP d'une sauvegarde réussie.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { downloadStorageObject, isSafeBackupKey } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }
  if (!(await hasPermission(user, "backups.manage"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!id) return NextResponse.json({ error: "Sauvegarde invalide" }, { status: 400 });

  const rows = await dbQuery<{ chemin: string | null; statut: string }>("sauvegardes", {
    columns: "chemin,statut",
    filter: { id: { $eq: id } },
    limit: 1,
  });
  const row = rows[0];
  if (!row || row.statut !== "REUSSIE" || !row.chemin || !isSafeBackupKey(row.chemin)) {
    return NextResponse.json({ error: "Fichier de sauvegarde introuvable" }, { status: 404 });
  }

  const file = await downloadStorageObject(row.chemin);
  if (!file) return NextResponse.json({ error: "Fichier de sauvegarde introuvable" }, { status: 404 });

  return new NextResponse(file.bytes, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="sauvegarde-${id}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
