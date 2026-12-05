/**
 * Mots de passe et réexport de la session JWT.
 *
 * Les empreintes sont des hash bcrypt (coût 12). Le jeton lui-même vit
 * dans `lib/jwt.ts` pour que le middleware n'ait pas à charger bcrypt.
 */

import bcrypt from "bcryptjs";

export {
  SESSION_COOKIE_NAME,
  JWT_EXPIRES_IN,
  createToken,
  verifyToken,
  getCookieOptions,
  type SessionPayload,
} from "./jwt";

/**
 * Hash un mot de passe en clair.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Vérifie un mot de passe en clair contre une empreinte bcrypt.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
