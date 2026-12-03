/**
 * Middleware de protection des routes.
 *
 * Redirige les utilisateurs non authentifiés vers /login sauf pour :
 * - Les routes publiques (/login)
 * - Les API d'authentification (/api/auth/*)
 * - Les fichiers statiques
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Chemins publics
  const publicPaths = [
    "/login",
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/session",
    "/manifest.json",
    "/sw.js",
  ];

  // Autoriser l'accès aux chemins publics
  if (publicPaths.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Vérifier la session
  const sessionCookie = request.cookies.get("auth_session");

  if (!sessionCookie) {
    // Rediriger vers login
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
