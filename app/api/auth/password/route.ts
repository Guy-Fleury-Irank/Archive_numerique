/**
 * Changement du mot de passe de la personne connectée.
 */

import { NextRequest, NextResponse } from "next/server";
import { hashPassword, verifyPassword, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/session";
import { dbGet, dbUpdate, dbInsert } from "@/lib/supabase-db";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ error: "Non authentifie" }, { status: 401 });
  }

  let body: { current?: string; next?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const current = body.current ?? "";
  const next = body.next ?? "";
  if (next.length < 8) {
    return NextResponse.json({ error: "Le nouveau mot de passe doit contenir au moins 8 caracteres" }, { status: 400 });
  }
  if (next === current) {
    return NextResponse.json({ error: "Choisissez un mot de passe different" }, { status: 400 });
  }

  const row = await dbGet<{ mot_de_passe: string }>("utilisateurs", "id", user.id);
  if (!row || !(await verifyPassword(current, row.mot_de_passe))) {
    return NextResponse.json({ error: "Mot de passe actuel incorrect" }, { status: 401 });
  }

  await dbUpdate("utilisateurs", { id: { $eq: user.id } }, {
    mot_de_passe: await hashPassword(next),
  });
  await dbInsert("journal_audit", {
    action: "auth.password",
    details: "Mot de passe modifie",
    utilisateur_id: user.id,
  });

  return NextResponse.json({ success: true });
}
