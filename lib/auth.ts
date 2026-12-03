/**
 * Utilitaires d'authentification — Ambassade du Burundi à Moscou.
 *
 * Approche D1-native : les tokens JWT sont signés avec EdDSA (via jose)
 * et stockés dans des cookies HTTP-only. Les mots de passe sont hashés
 * avec bcryptjs avant stockage dans la table `utilisateurs`.
 *
 * Ce module ne dépend pas de l'API D1 lors du build : il ne fait qu'exposer
 * des fonctions qui s'exécutent dans les route handlers, là où le binding
 * `env.DB` est disponible.
 */

import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";

// ============================================================================
// Constantes
// ============================================================================

/** Clé secrète pour signer les JWT. À définir dans les secrets Cloudflare. */
const JWT_SECRET =
  new TextEncoder().encode(
    process.env.JWT_SECRET ?? "dev-secret-change-in-production-min-32-bytes"
  );

/** Durée de vie du token JWT (7 jours en secondes). */
const JWT_EXPIRES_IN = 7 * 24 * 60 * 60;

/** Nom du cookie de session. */
export const SESSION_COOKIE_NAME = "auth_session";

// ============================================================================
// Hashing de mots de passe
// ============================================================================

/**
 * Hash un mot de passe en clair avec bcrypt.
 *
 * @param password — mot de passe en clair
 * @returns hash bcrypt (coût 12)
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Vérifie un mot de passe en clair contre un hash bcrypt.
 *
 * @param password — mot de passe en clair
 * @param hash — hash bcrypt stocké en base
 * @returns `true` si la vérification réussit
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ============================================================================
// JWT — création, vérification, décodage
// ============================================================================

export interface SessionPayload {
  sub: string;   // id utilisateur
  email: string;
  name: string;
  role_id: number;
}

/**
 * Génère un token JWT pour un utilisateur authentifié.
 *
 * @param user — objet utilisateur minimal
 * @returns token JWT signé
 */
export async function createToken(user: { id: number; email: string; name: string; role_id: number }): Promise<string> {
  const jwt = new SignJWT({
    sub: String(user.id),
    email: user.email,
    name: user.name,
    role_id: user.role_id,
  });
  return jwt
    .setProtectedHeader({ alg: "EdDSA" })
    .setIssuedAt()
    .setIssuer("ambassade-burundi-moscou")
    .setSubject(String(user.id))
    .setExpirationTime(`${JWT_EXPIRES_IN}s`)
    .sign(JWT_SECRET);
}

/**
 * Vérifie et décode un token JWT.
 *
 * @param token — token JWT à vérifier
 * @returns payload décodé ou `null` si invalide
 */
export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      issuer: "ambassade-burundi-moscou",
    });
    return {
      sub: payload.sub as string,
      email: payload.email as string,
      name: payload.name as string,
      role_id: payload.role_id as number,
    } as SessionPayload;
  } catch {
    return null;
  }
}

// ============================================================================
// Cookies de session
// ============================================================================

/**
 * Options de cookie HTTP-only sécurisé.
 */
export function getCookieOptions(): {
  httpOnly: boolean;
  sameSite: "lax" | "strict";
  path: string;
  maxAge: number;
  secure?: boolean;
} {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: JWT_EXPIRES_IN,
    secure: isProd,
  };
}

/**
 * Supprime le cookie de session (déconnexion).
 */
export function clearSessionCookie(): ResponseInit {
  const headers = new Headers();
  headers.set(
    "set-cookie",
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0;${
      process.env.NODE_ENV === "production" ? " Secure;" : ""
    }`
  );
  return { headers };
}
