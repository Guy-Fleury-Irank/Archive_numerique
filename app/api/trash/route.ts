/**
 * Route API — Liste des documents en corbeille (/api/trash).
 *
 * Renvoie tous les documents marques est_supprime=1, tries par
 * urgence de purge (date_suppression_definitive asc).
 * Requiert une session valide.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbQuery } from "@/lib/supabase-db";
import { getAuthenticatedUser } from "@/lib/session";

export async function GET(request: NextRequest) {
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

  try {
    const trash = await dbQuery("documents", {
      filter: { est_supprime: { $eq: 1 } },
      order: "date_suppression_definitive.asc",
    });

    // Calculer les jours restants avant purge
    const result = trash.map((doc: any) => {
      const now = new Date();
      const purgeDate = new Date(doc.date_suppression_definitive);
      const daysRemaining = Math.ceil((purgeDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      return {
        ...doc,
        jours_restants: daysRemaining,
        purge_imminente: daysRemaining <= 7,
      };
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Erreur lecture corbeille:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}
