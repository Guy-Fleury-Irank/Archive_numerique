/**
 * Cinq derniers documents visibles par l'agent connecté.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";
import { getAuthenticatedUser } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { documentScope, withOwners } from "@/lib/access";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const scope = await documentScope(user, 0);
  if (!scope.allowed) return NextResponse.json([]);

  try {
    const recent = await dbQuery<{
      id: number;
      titre: string;
      type_document: string;
      date_archivage: string;
      niveau_confidentialite: string;
      archive_par: number | null;
    }>("documents", {
      columns: "id,titre,type_document,date_archivage,niveau_confidentialite,archive_par",
      filter: scope.filter,
      or: scope.or,
      order: "date_archivage.desc",
      limit: 5,
    });
    const named = await withOwners(recent);
    return NextResponse.json(
      named.map((row) => ({
        id: row.id,
        titre: row.titre,
        type_document: row.type_document,
        date_archivage: row.date_archivage,
        niveau_confidentialite: row.niveau_confidentialite,
        archive_par: row.proprietaire,
      }))
    );
  } catch (err) {
    console.error("Erreur activite:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}
