/**
 * Déconnexion : efface le cookie de session.
 */

import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", { ...getCookieOptions(), maxAge: 0 });
  return response;
}
