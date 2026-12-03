/**
 * Route API — Vérification de session (/api/auth/session).
 *
 * Décodage du token JWT et renvoie les données de l'utilisateur.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const payload = await verifyToken(sessionCookie);
  if (!payload) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const user = await getAuthenticatedUser(sessionCookie);

  if (!user) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      email: user.email,
      nom: user.nom,
      prenom: user.prenom,
      name: user.name,
      role_nom: user.role_nom,
      role_id: user.role_id,
      actif: user.actif === 1,
    },
  });
}
