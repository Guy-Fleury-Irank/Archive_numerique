/**
 * Session courante : identité et permissions du rôle.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { getAuthenticatedUser, getRolePermissions } from "@/lib/session";

export async function GET(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(sessionCookie);

  if (!user || Number(user.actif) !== 1) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const permissions = await getRolePermissions(user.role_id);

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
      actif: true,
      permissions,
    },
  });
}
