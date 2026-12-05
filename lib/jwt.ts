/**
 * Jetons de session — Ambassade du Burundi à Moscou.
 *
 * Signature HS256 (clé symétrique). Le module ne charge pas bcrypt afin
 * de rester utilisable dans le middleware Edge.
 */

import { SignJWT, jwtVerify } from "jose";

/** Nom du cookie de session. */
export const SESSION_COOKIE_NAME = "auth_session";

/** Durée de vie du jeton (7 jours, en secondes). */
export const JWT_EXPIRES_IN = 7 * 24 * 60 * 60;

const DEV_SECRET = "dev-secret-change-in-production-min-32-bytes";

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role_id: number;
}

/**
 * Clé de signature. En production, JWT_SECRET est obligatoire et ne peut
 * pas rester sur la valeur de développement.
 */
function secretKey(): Uint8Array | null {
  const raw = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === "production";
  if (!raw || raw === DEV_SECRET) {
    if (isProd) return null;
    return new TextEncoder().encode(raw || DEV_SECRET);
  }
  return new TextEncoder().encode(raw);
}

/**
 * Génère un jeton JWT pour un utilisateur authentifié.
 */
export async function createToken(user: {
  id: number;
  email: string;
  name: string;
  role_id: number;
}): Promise<string> {
  const key = secretKey();
  if (!key) {
    throw new Error("JWT_SECRET manquant ou encore égal à la valeur de développement");
  }
  return new SignJWT({
    email: user.email,
    name: user.name,
    role_id: user.role_id,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer("ambassade-burundi-moscou")
    .setSubject(String(user.id))
    .setExpirationTime(`${JWT_EXPIRES_IN}s`)
    .sign(key);
}

/**
 * Vérifie un jeton JWT. Renvoie `null` s'il est absent, expiré ou mal signé.
 */
export async function verifyToken(token: string): Promise<SessionPayload | null> {
  const key = secretKey();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(token, key, {
      issuer: "ambassade-burundi-moscou",
      algorithms: ["HS256"],
    });
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.role_id !== "number") {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "",
      role_id: payload.role_id,
    };
  } catch {
    return null;
  }
}

/**
 * Options du cookie HTTP-only.
 */
export function getCookieOptions(): {
  httpOnly: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
  secure: boolean;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: JWT_EXPIRES_IN,
    secure: process.env.NODE_ENV === "production",
  };
}
