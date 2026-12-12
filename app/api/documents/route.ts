/**
 * Liste et création des documents.
 * La lecture est limitée au périmètre du rôle (public, ou confidentiel).
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbInsert, dbGet } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { documentScope, sanitizeSearchTerm, withOwners } from "@/lib/access";
import { isSafeStorageKey, storageObjectExists } from "@/lib/storage";

async function requireUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return null;
  return user;
}

export async function GET(request: NextRequest) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });

  const scope = await documentScope(user, 0);
  if (!scope.allowed) {
    return NextResponse.json({ documents: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } });
  }

  const { searchParams } = new URL(request.url);
  const search = sanitizeSearchTerm(searchParams.get("search") ?? searchParams.get("q") ?? "");
  const type = searchParams.get("type");
  const confidentialite = searchParams.get("confidentialite") ?? searchParams.get("conf");
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10) || 20));

  const filter: Record<string, unknown> = { ...scope.filter };
  if (type) filter.type_document = { $eq: type };
  if (confidentialite) filter.niveau_confidentialite = { $eq: confidentialite };
  if (search) filter.titre = { $ilike: `*${search}*` };

  try {
    const [rows, totalRows] = await Promise.all([
      dbQuery("documents", {
        filter,
        or: scope.or,
        order: "date_archivage.desc",
        range: [(page - 1) * limit, page * limit - 1],
      }),
      dbQuery<{ id: number }>("documents", {
        columns: "id",
        filter,
        or: scope.or,
      }),
    ]);

    const documents = await withOwners(
      rows as { archive_par: number | null }[]
    );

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
    console.error("Erreur liste documents:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await requireUser(request);
  if (!user) return NextResponse.json({ error: "Non authentifie" }, { status: 401 });

  if (!(await hasPermission(user, "documents.upload"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  let body: {
    titre?: string;
    description?: string;
    date_document?: string;
    type_document?: string;
    chemin_fichier?: string;
    niveau_confidentialite?: string;
    expediteur?: string;
    destinataire?: string;
    reference?: string;
    mots_cles?: string;
    dossier_id?: number | null;
    taille?: number;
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

  const validTypes = ["PDF", "WORD", "EXCEL", "IMAGE"];
  if (!validTypes.includes(body.type_document)) {
    return NextResponse.json({ error: "Type de document invalide" }, { status: 400 });
  }

  const validConf = ["PUBLIC_INTERNE", "CONFIDENTIEL", "SECRET"];
  const confidentialite = body.niveau_confidentialite ?? "PUBLIC_INTERNE";
  if (!validConf.includes(confidentialite)) {
    return NextResponse.json({ error: "Niveau de confidentialite invalide" }, { status: 400 });
  }

  if (!isSafeStorageKey(body.chemin_fichier)) {
    return NextResponse.json({ error: "Chemin de fichier invalide" }, { status: 400 });
  }

  try {
    const exists = await storageObjectExists(body.chemin_fichier);
    if (!exists) {
      return NextResponse.json({ error: "Fichier introuvable dans le stockage" }, { status: 400 });
    }

    const already = await dbGet("documents", "chemin_fichier", body.chemin_fichier);
    if (already) {
      return NextResponse.json({ error: "Ce fichier est deja archive" }, { status: 409 });
    }

    const dossierId = body.dossier_id ? Number(body.dossier_id) : null;
    if (dossierId) {
      const dossier = await dbGet<{ statut: string }>("dossiers", "id", dossierId);
      if (!dossier) return NextResponse.json({ error: "Dossier introuvable" }, { status: 400 });
      if (dossier.statut === "CLOS") {
        return NextResponse.json({ error: "Ce dossier est clos" }, { status: 400 });
      }
    }

    const taille = Number(body.taille);
    const doc = await dbInsert("documents", {
      titre: body.titre.trim(),
      description: body.description?.trim() || null,
      date_document: body.date_document,
      type_document: body.type_document,
      chemin_fichier: body.chemin_fichier,
      niveau_confidentialite: confidentialite,
      expediteur: body.expediteur?.trim() || null,
      destinataire: body.destinataire?.trim() || null,
      reference: body.reference?.trim() || null,
      mots_cles: body.mots_cles?.trim() || null,
      dossier_id: dossierId,
      archive_par: user.id,
      taille: Number.isFinite(taille) && taille >= 0 ? Math.floor(taille) : 0,
    });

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
