/**
 * Demandes de sauvegarde.
 * Ceci n'exporte pas les fichiers : la ligne reste au statut DEMANDEE.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbInsert } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

async function requireManager(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return { user: null, status: 401 as const };
  if (!(await hasPermission(user, "backups.manage"))) return { user: null, status: 403 as const };
  return { user, status: 200 as const };
}

export async function GET(request: NextRequest) {
  const { user, status } = await requireManager(request);
  if (!user) {
    return NextResponse.json(
      { error: status === 403 ? "Permission refusee" : "Non authentifie" },
      { status }
    );
  }

  try {
    const rows = await dbQuery<{
      id: number;
      date_sauvegarde: string;
      type: string;
      chemin: string | null;
      statut: string;
      taille: number;
      utilisateur_id: number | null;
    }>("sauvegardes", {
      columns: "id,date_sauvegarde,type,chemin,statut,taille,utilisateur_id",
      order: "date_sauvegarde.desc",
      limit: 50,
    });
    return NextResponse.json(rows);
  } catch (err) {
    console.error("Erreur sauvegardes:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { user, status } = await requireManager(request);
  if (!user) {
    return NextResponse.json(
      { error: status === 403 ? "Permission refusee" : "Non authentifie" },
      { status }
    );
  }

  try {
    const created = await dbInsert("sauvegardes", {
      type: "MANUELLE",
      statut: "DEMANDEE",
      taille: 0,
      chemin: null,
      utilisateur_id: user.id,
    });
    await dbInsert("journal_audit", {
      action: "backups.request",
      details: "Demande de sauvegarde enregistree, aucun fichier exporte",
      utilisateur_id: user.id,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("Erreur demande sauvegarde:", err);
    return NextResponse.json({ error: "Erreur lors de la demande" }, { status: 500 });
  }
}
