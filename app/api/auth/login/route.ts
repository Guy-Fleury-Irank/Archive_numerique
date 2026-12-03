/**
 * Route API — Connexion utilisateur (/api/auth/login).
 *
 * Reçoit email + mot de passe en JSON, vérifie contre Supabase,
 * et renvoie un token JWT dans un cookie HTTP-only.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, createToken, getCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";
import { dbGet } from "@/lib/supabase-db";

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
  let body: { email: string; password: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const { email, password } = body;
  if (!email || !password) {
    return NextResponse.json({ error: "Email et mot de passe requis" }, { status: 400 });
  }

  try {
    const user = await dbGet<Utilisateur>("utilisateurs", "email", email);

    if (!user || !user.mot_de_passe) {
      return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    }

    if (user.actif !== 1) {
      return NextResponse.json({ error: "Compte desactive" }, { status: 403 });
    }

    const valid = await verifyPassword(password, user.mot_de_passe);
    if (!valid) {
      return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    }

    // Créer le token JWT
    const token = await createToken({
      id: Number(user.id),
      email: user.email,
      name: `${user.nom} ${user.prenom}`,
      role_id: Number(user.role_id),
    });

    // Cookie de session
    const cookieOpts = getCookieOptions();
    const setCookie = `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${cookieOpts.maxAge};${
      process.env.NODE_ENV === "production" ? " Secure;" : ""
    }`;

    return NextResponse.json({ success: true }, { headers: { "set-cookie": setCookie } });
  } catch (err) {
    console.error("Erreur login:", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
