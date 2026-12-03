/**
 * Route API — Activité récente du dashboard (/api/dashboard/activity).
 *
 * Renvoie les 5 derniers documents ajoutés (non supprimés).
 */

import { NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";

export async function GET() {
  try {
    const recent = await dbQuery("documents", {
      filter: { est_suppile: { $eq: 0 } },
      order: "date_archivage.desc",
      limit: 5,
    });

    return NextResponse.json(recent);
  } catch (err) {
    console.error("Erreur activité:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}
