/**
 * Corbeille. À chaque consultation, les documents dont les deux mois
 * sont écoulés sont purgés (fichier puis ligne).
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbDelete, dbInsert, type Document } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { documentScope, withOwners } from "@/lib/access";
import { removeStorageObject } from "@/lib/storage";

async function requireTrashUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return null;
  const allowed =
    (await hasPermission(user, "trash.restore")) ||
    (await hasPermission(user, "documents.delete"));
  if (!allowed) return null;
  return user;
}

async function purgeExpired(userId: number) {
  const due = await dbQuery<Document>("documents", {
    columns: "id,chemin_fichier,titre",
    filter: {
      est_supprime: { $eq: 1 },
      date_suppression_definitive: { $lte: new Date().toISOString() },
    },
  });

  for (const doc of due) {
    try {
      if (doc.chemin_fichier) await removeStorageObject(doc.chemin_fichier);
      await dbDelete("documents", { id: { $eq: doc.id } });
      await dbInsert("journal_audit", {
        action: "trash.purge",
        details: `Purge automatique : ${doc.id} - ${doc.titre}`,
        utilisateur_id: userId,
      });
    } catch (err) {
      console.error("Purge ignoree pour", doc.id, err);
    }
  }
}

export async function GET(request: NextRequest) {
  const user = await requireTrashUser(request);
  if (!user) return NextResponse.json({ error: "Permission refusee" }, { status: 403 });

  const scope = await documentScope(user, 1);
  if (!scope.allowed) return NextResponse.json([]);

  try {
    await purgeExpired(user.id);
    const trash = await dbQuery<Document>("documents", {
      filter: scope.filter,
      or: scope.or,
      order: "date_suppression_definitive.asc",
    });
    const named = await withOwners(trash);
    const now = Date.now();
    return NextResponse.json(
      named.map((doc) => {
        const purgeDate = new Date(doc.date_suppression_definitive ?? 0).getTime();
        const daysRemaining = Math.ceil((purgeDate - now) / (1000 * 60 * 60 * 24));
        return { ...doc, jours_restants: daysRemaining, purge_imminente: daysRemaining <= 7 };
      })
    );
  } catch (err) {
    console.error("Erreur lecture corbeille:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}
