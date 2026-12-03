/**
 * Route API — Recherche avancee (/api/search).
 *
 * GET : recherche multi-champs avec filtre par plage de dates,
 * type de document, niveau de confidentialite, expediteur, etc.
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

  const user = await getAuthenticatedUser(sessionCookie);
  if (!user || user.actif !== 1) {
    return NextResponse.json({ error: "Utilisateur non authentifie" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const dateDebut = searchParams.get("date_debut");
  const dateFin = searchParams.get("date_fin");
  const type = searchParams.get("type");
  const confidentialite = searchParams.get("confidentialite");
  const expediteur = searchParams.get("expediteur");
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = parseInt(searchParams.get("limit") ?? "20", 10);

  const filter: Record<string, unknown> = { est_suppile: { $eq: 0 } };

  if (query) {
    filter["titre.cs"] = query;
  }
  if (dateDebut) {
    filter["date_document.gte"] = dateDebut;
  }
  if (dateFin) {
    filter["date_document.lte"] = dateFin;
  }
  if (type) {
    filter["type_document.eq"] = type;
  }
  if (confidentialite) {
    filter["niveau_confidentialite.eq"] = confidentialite;
  }
  if (expediteur) {
    filter["expediteur.cs"] = expediteur;
  }

  try {
    const documents = await dbQuery("documents", {
      filter,
      order: "date_archivage.desc",
      range: [(page - 1) * limit, page * limit - 1],
    });

    const total = await dbQuery<{ id: number }>("documents", { filter });

    return NextResponse.json({
      documents,
      pagination: {
        page,
        limit,
        total: total.length,
        pages: Math.ceil(total.length / limit),
      },
    });
  } catch (err) {
    console.error("Erreur recherche:", err);
    return NextResponse.json({ error: "Erreur lors de la recherche" }, { status: 500 });
  }
}
