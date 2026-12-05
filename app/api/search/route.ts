/**
 * Recherche multi-critères, dans le périmètre de lecture de l'agent.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";
import { getAuthenticatedUser } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { documentScope, sanitizeSearchTerm, withOwners } from "@/lib/access";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  const scope = await documentScope(user, 0);
  if (!scope.allowed) {
    return NextResponse.json({ documents: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } });
  }

  const { searchParams } = new URL(request.url);
  const query = sanitizeSearchTerm(searchParams.get("q") ?? "");
  const dateDebut = searchParams.get("date_debut") ?? searchParams.get("from");
  const dateFin = searchParams.get("date_fin") ?? searchParams.get("to");
  const type = searchParams.get("type");
  const confidentialite = searchParams.get("confidentialite") ?? searchParams.get("conf");
  const expediteur = sanitizeSearchTerm(searchParams.get("expediteur") ?? searchParams.get("exp") ?? "");
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10) || 20));

  const filter: Record<string, unknown> = { ...scope.filter };
  if (dateDebut) filter.date_document = { ...(filter.date_document as object), $gte: dateDebut };
  if (dateFin) filter.date_document = { ...(filter.date_document as object), $lte: dateFin };
  if (type) filter.type_document = { $eq: type };
  if (confidentialite) filter.niveau_confidentialite = { $eq: confidentialite };
  if (expediteur) filter.expediteur = { $ilike: `*${expediteur}*` };

  // Un seul opérateur par colonne : si les deux dates sont posées, le second
  // écrase le premier dans applyFilter. On les envoie en clés distinctes.
  if (dateDebut && dateFin) {
    delete filter.date_document;
    filter["date_document.gte"] = dateDebut;
    filter["date_document.lte"] = dateFin;
  }

  let or = scope.or;
  let and: string | undefined;
  if (query) {
    const text = `(titre.ilike.*${query}*,reference.ilike.*${query}*,mots_cles.ilike.*${query}*,expediteur.ilike.*${query}*,destinataire.ilike.*${query}*)`;
    if (scope.or) {
      and = `(or${scope.or},or${text})`;
      or = undefined;
    } else {
      or = text;
    }
  }

  try {
    const [rows, totalRows] = await Promise.all([
      dbQuery("documents", {
        filter,
        or,
        and,
        order: "date_archivage.desc",
        range: [(page - 1) * limit, page * limit - 1],
      }),
      dbQuery<{ id: number }>("documents", { columns: "id", filter, or, and }),
    ]);
    const documents = await withOwners(rows as { archive_par: number | null }[]);
    return NextResponse.json({
      documents,
      pagination: {
        page,
        limit,
        total: totalRows.length,
        pages: Math.ceil(totalRows.length / limit),
      },
    });
  } catch (err) {
    console.error("Erreur recherche:", err);
    return NextResponse.json({ error: "Erreur lors de la recherche" }, { status: 500 });
  }
}
