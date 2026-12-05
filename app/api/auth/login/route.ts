/**
 * Connexion : vérifie l'e-mail et le mot de passe, pose un cookie HTTP-only.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, createToken, getCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbQuery } from "@/lib/supabase-db";

interface Utilisateur {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  mot_de_passe: string;
  role_id: number;
  actif: number;
}

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const email = body.email?.trim() ?? "";
  const password = body.password ?? "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email et mot de passe requis" }, { status: 400 });
  }

  try {
    const rows = await dbQuery<Utilisateur>("utilisateurs", {
      filter: { email: { $ilike: email } },
      limit: 1,
    });
    const user = rows[0];

    if (!user || !user.mot_de_passe) {
      return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    }

    if (Number(user.actif) !== 1) {
      return NextResponse.json({ error: "Compte desactive" }, { status: 403 });
    }

    const valid = await verifyPassword(password, user.mot_de_passe);
    if (!valid) {
      return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    }

    const token = await createToken({
      id: Number(user.id),
      email: user.email,
      name: `${user.nom} ${user.prenom}`,
      role_id: Number(user.role_id),
    });

    const response = NextResponse.json({ success: true });
    response.cookies.set(SESSION_COOKIE_NAME, token, getCookieOptions());
    return response;
  } catch (err) {
    console.error("Erreur login:", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
