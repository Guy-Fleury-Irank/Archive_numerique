/**
 * Journal d'audit. Réservé aux rôles qui ont la permission `audit.read`.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }
  if (!(await hasPermission(user, "audit.read"))) {
    return NextResponse.json({ error: "Permission refusee" }, { status: 403 });
  }

  try {
    const rows = await dbQuery<{
      id: number;
      action: string;
      date_action: string;
      details: string | null;
      utilisateur_id: number | null;
    }>("journal_audit", {
      columns: "id,action,date_action,details,utilisateur_id",
      order: "date_action.desc",
      limit: 100,
    });

    const ids = [
      ...new Set(
        rows
          .map((row) => (row.utilisateur_id == null ? null : Number(row.utilisateur_id)))
          .filter((id): id is number => id != null && !Number.isNaN(id))
      ),
    ];
    const names = new Map<number, string>();
    if (ids.length > 0) {
      const people = await dbQuery<{ id: number; nom: string; prenom: string }>("utilisateurs", {
        columns: "id,nom,prenom",
        filter: { id: { $in: ids } },
      });
      for (const person of people) {
        names.set(Number(person.id), `${person.prenom} ${person.nom}`.trim());
      }
    }

    return NextResponse.json(
      rows.map((row) => ({
        id: row.id,
        action: row.action,
        date_action: row.date_action,
        details: row.details,
        auteur: row.utilisateur_id == null ? null : (names.get(Number(row.utilisateur_id)) ?? null),
      }))
    );
  } catch (err) {
    console.error("Erreur journal:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}
