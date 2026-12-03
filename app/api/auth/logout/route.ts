/**
 * Route API — Déconnexion (/api/auth/logout).
 *
 * Supprime le cookie de session JWT.
 */

import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, clearSessionCookie } from "@/lib/auth";

export async function POST() {
  const init = clearSessionCookie();
  return NextResponse.json({ success: true }, { status: 200, headers: init.headers });
}
