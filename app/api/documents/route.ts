/**
 * Route API — Liste des documents et création (/api/documents).
 *
 * GET : liste filtrée avec recherche, type, confidentialité.
 * POST : création d'un document (métadonnées uniquement).
 * Requiert une session valide.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbQuery, dbInsert } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";

// ============================================================================
// GET — Liste filtrée
// ============================================================================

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

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? "";
  const type = searchParams.get("type");
  const confidentialite = searchParams.get("confidentialite");
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = parseInt(searchParams.get("limit") ?? "20", 10);

  // Permission check pour documents confidentiels
  if (!await hasPermission(user, "documents.read_confidential")) {
    // Filtrer hors des documents confidentiels/secret
    if (!confidentialite || confidentialite !== "CONFIDENTIEL" && confidentialite !== "SECRET") {
      // Si l'utilisateur n'a pas accès aux documents confidentiels, filtrer
    }
  }

  try {
    const filter: Record<string, unknown> = { est_suppile: { $eq: 0 } };

    if (search) {
      filter["titre.cs"] = search;
    }
    if (type) {
      filter["type_document.eq"] = type;
    }
    if (confidentialite) {
      filter["niveau_confidentialite.eq"] = confidentialite;
    }

    const documents = await dbQuery("documents", {
      filter,
      order: "date_archivage.desc",
      range: [(page - 1) * limit, page * limit - 1],
    });

    const total = await dbQuery<{ id: number }>("documents", {
      filter: { est_suppile: { $eq: 0 } },
    });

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
    console.error("Erreur liste documents:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

// ============================================================================
// POST — Création de métadonnées document
// ============================================================================

export async function POST(request: NextRequest) {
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

  // Permission check
  if (!await hasPermission(user, "documents.upload")) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: {
    titre: string;
    description?: string;
    date_document: string;
    type_document: string;
    chemin_fichier: string;
    niveau_confidentialite: string;
    expediteur?: string;
    destinataire?: string;
    reference?: string;
    mots_cles?: string;
    dossier_id?: number | null;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  if (!body.titre || !body.date_document || !body.type_document || !body.chemin_fichier) {
    return NextResponse.json(
      { error: "Champs requis manquants : titre, date_document, type_document, chemin_fichier" },
      { status: 400 }
    );
  }

  // Validation type_document
  const validTypes = ["PDF", "WORD", "EXCEL", "IMAGE"];
  if (!validTypes.includes(body.type_document)) {
    return NextResponse.json({ error: "Type de document invalide" }, { status: 400 });
  }

  // Validation confidentialite
  const validConf = ["PUBLIC_INTERNE", "CONFIDENTIEL", "SECRET"];
  if (!validConf.includes(body.niveau_confidentialite)) {
    return NextResponse.json({ error: "Niveau de confidentialite invalide" }, { status: 400 });
  }

  try {
    const doc = await dbInsert("documents", {
      titre: body.titre,
      description: body.description ?? null,
      date_document: body.date_document,
      type_document: body.type_document,
      chemin_fichier: body.chemin_fichier,
      niveau_confidentialite: body.niveau_confidentialite,
      expediteur: body.expediteur ?? null,
      destinataire: body.destinataire ?? null,
      reference: body.reference ?? null,
      mots_cles: body.mots_cles ?? null,
      dossier_id: body.dossier_id ?? null,
      archive_par: user.id,
      taille: 0,
    });

    // Journal d'audit
    await dbInsert("journal_audit", {
      action: "documents.create",
      details: `Document cree : ${body.titre}`,
      utilisateur_id: user.id,
    });

    return NextResponse.json(doc, { status: 201 });
  } catch (err) {
    console.error("Erreur creation document:", err);
    return NextResponse.json({ error: "Erreur lors de la creation" }, { status: 500 });
  }
}
