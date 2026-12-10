/**
 * Stockage des fichiers dans Supabase Storage.
 * Le seau reste privé : les téléchargements passent par l'API.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const STORAGE_BUCKET = "documents";

let client: SupabaseClient | null = null;

/**
 * Client Supabase avec la clé service_role. Créé au premier appel
 * pour ne pas faire échouer le build quand les variables sont absentes.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL et SUPABASE_KEY doivent être définis");
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/**
 * Clé produite par l'upload : annee/mois/uuid.ext
 */
export function isSafeStorageKey(key: string): boolean {
  return /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{1,8}$/i.test(key);
}

/**
 * Clé d'une sauvegarde : backups/annee/mois/uuid.zip
 */
export function isSafeBackupKey(key: string): boolean {
  return /^backups\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.zip$/i.test(key);
}

/**
 * Indique si l'objet existe dans le seau.
 */
export async function storageObjectExists(key: string): Promise<boolean> {
  const slash = key.lastIndexOf("/");
  if (slash < 0) return false;
  const folder = key.slice(0, slash);
  const name = key.slice(slash + 1);
  const { data, error } = await getSupabaseAdmin()
    .storage.from(STORAGE_BUCKET)
    .list(folder, { search: name, limit: 100 });
  if (error || !data) return false;
  return data.some((item) => item.name === name);
}

/**
 * Supprime un objet. L'erreur est remontée à l'appelant.
 */
export async function removeStorageObject(key: string): Promise<void> {
  const { error } = await getSupabaseAdmin().storage.from(STORAGE_BUCKET).remove([key]);
  if (error) throw new Error(error.message);
}

/**
 * Télécharge un objet. `null` s'il est introuvable.
 */
export async function downloadStorageObject(
  key: string
): Promise<{ bytes: ArrayBuffer; contentType: string } | null> {
  const { data, error } = await getSupabaseAdmin().storage.from(STORAGE_BUCKET).download(key);
  if (error || !data) return null;
  return {
    bytes: await data.arrayBuffer(),
    contentType: data.type || "application/octet-stream",
  };
}

/**
 * Envoie un objet dans le seau privé.
 */
export async function uploadStorageObject(
  key: string,
  bytes: Uint8Array,
  contentType: string
): Promise<void> {
  const { error } = await getSupabaseAdmin().storage.from(STORAGE_BUCKET).upload(key, bytes, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
}
