/**
 * Indicateurs du tableau de bord, calculés dans le périmètre de lecture.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";
import { getAuthenticatedUser } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { documentScope } from "@/lib/access";

const EMPTY = { total: 0, confidentiel: 0, confidentiels: 0, sans_dossier: 0, orphelins: 0, recents: 0, cette_semaine: 0 };

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const scope = await documentScope(user, 0);
  if (!scope.allowed) return NextResponse.json(EMPTY);

  try {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const base = { filter: scope.filter, or: scope.or, columns: "id" };
    const [total, classified, orphans, week] = await Promise.all([
      dbQuery<{ id: number }>("documents", base),
      dbQuery<{ id: number }>("documents", {
        ...base,
        filter: {
          ...scope.filter,
          niveau_confidentialite: { $in: ["CONFIDENTIEL", "SECRET"] },
        },
      }),
      dbQuery<{ id: number }>("documents", {
        ...base,
        filter: { ...scope.filter, dossier_id: { $eq: null } },
      }),
      dbQuery<{ id: number }>("documents", {
        ...base,
        filter: { ...scope.filter, date_archivage: { $gte: weekStart.toISOString() } },
      }),
    ]);

    const confidentiel = classified.length;
    const sansDossier = orphans.length;
    const recents = week.length;
    return NextResponse.json({
      total: total.length,
      confidentiel,
      confidentiels: confidentiel,
      sans_dossier: sansDossier,
      orphelins: sansDossier,
      recents,
      cette_semaine: recents,
    });
  } catch (err) {
    console.error("Erreur stats dashboard:", err);
    return NextResponse.json({ error: "Erreur lors du chargement des statistiques" }, { status: 500 });
  }
}
