/**
 * Route API — Statistiques du dashboard (/api/dashboard/stats).
 *
 * Renvoie 4 KPI : total documents, documents confidentiels,
 * documents orphelins (sans dossier), documents de cette semaine.
 *
 * Ne nécessite pas de permission d'authentification (dashboard public).
 */

import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";

export async function GET() {
  try {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const [total, confidential, orphelins, semaine] = await Promise.all([
      dbQuery<{ id: number }>("documents", { filter: { est_supprime: { $eq: 0 } } }),
      dbQuery<{ id: number }>("documents", {
        filter: {
          est_supprime: { $eq: 0 },
          niveau_confidentialite: { $eq: "CONFIDENTIEL" },
        },
      }),
      dbQuery<{ id: number }>("documents", {
        filter: { est_supprime: { $eq: 0 }, dossier_id: { $eq: null } },
      }),
      dbQuery<{ id: number }>("documents", {
        filter: {
          est_supprime: { $eq: 0 },
          date_document: { $gte_date: weekStart.toISOString() },
        },
      }),
    ]);

    return NextResponse.json({
      total: total.length,
      confidentiels: confidential.length,
      orphelins: orphelins.length,
      cette_semaine: semaine.length,
    });
  } catch (err) {
    console.error("Erreur stats dashboard:", err);
    return NextResponse.json({ error: "Erreur lors du chargement des statistiques" }, { status: 500 });
  }
}
