/**
 * Couche d'accès à la base de données Supabase (PostgreSQL).
 *
 * Utilise l'API PostgREST de Supabase pour exécuter les requêtes SQL.
 * Remplace `lib/db.ts` + `lib/cloudflare-bindings.ts` (D1).
 *
 * Variables d'environnement requises :
 *   SUPABASE_URL  - ex: https://xxx.supabase.co
 *   SUPABASE_KEY  - service_role key (admin)
 */

// ============================================================================
// Configuration
// ============================================================================

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("SUPABASE_URL et SUPABASE_KEY doivent être définis dans .env.local");
}

const BASE_URL = SUPABASE_URL.replace(/\/rest\/v1\/?$/, "");
const HEADERS = {
  "apikey": SUPABASE_KEY,
  "Authorization": `Bearer ${SUPABASE_KEY}`,
  "Content-Type": "application/json",
  "Prefer": "return=representation",
};

// ============================================================================
// Types
// ============================================================================

export interface Role {
  id: number;
  nom: string;
  description: string | null;
  est_systeme: number;
  actif: number;
  date_creation: string;
  date_maj: string;
}

export interface Permission {
  id: number;
  code: string;
  libelle: string;
  categorie: string;
  date_creation: string;
}

export interface Utilisateur {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  mot_de_passe: string;
  role_id: number;
  actif: number;
  date_creation: string;
  date_maj: string;
}

export interface Document {
  id: number;
  titre: string;
  description: string | null;
  date_document: string;
  type_document: string;
  chemin_fichier: string;
  taille: number;
  niveau_confidentialite: string;
  date_archivage: string;
  expediteur: string | null;
  destinataire: string | null;
  reference: string | null;
  mots_cles: string | null;
  dossier_id: number | null;
  archive_par: number | null;
  est_supprime: number;
  date_suppression: string | null;
  date_suppression_definitive: string | null;
}

export interface JournalAudit {
  id: number;
  action: string;
  date_action: string;
  details: string | null;
  utilisateur_id: number | null;
}

export interface UserRolePermission {
  role_id: number;
  permission_id: number;
  roles: { nom: string };
  permissions: { code: string };
}

// ============================================================================
// Helpers HTTP
// ============================================================================

async function supabaseRequest<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  table: string,
  options: {
    filter?: Record<string, unknown>;
    columns?: string;
    order?: string;
    limit?: number;
    range?: [number, number];
    json?: Record<string, unknown>;
  } = {}
): Promise<{ data: T | T[] | null; error?: string }> {
  try {
    let url = `${BASE_URL}/rest/v1/${table}`;
    const params = new URLSearchParams();

    // Columns
    if (options.columns) {
      params.set("columns", options.columns);
    }

    // Filter (PostgREST syntax: col.op=value)
    if (options.filter) {
      for (const [key, value] of Object.entries(options.filter)) {
        if (value === null || value === undefined) {
          params.set(`${key}.is`, "true");
        } else if (typeof value === "object" && value !== null && "$eq" in value) {
          params.set(`${key}.eq`, String(value["$eq"]));
        } else if (typeof value === "object" && value !== null && "$neq" in value) {
          params.set(`${key}.neq`, String(value["$neq"]));
        } else if (typeof value === "object" && value !== null && "$gte" in value) {
          params.set(`${key}.gte`, String(value["$gte"]));
        } else if (typeof value === "object" && value !== null && "$lte" in value) {
          params.set(`${key}.lte`, String(value["$lte"]));
        } else if (typeof value === "object" && value !== null && "$gte_date" in value) {
          params.set(`${key}.gte`, String(value["$gte_date"]));
        } else if (typeof value === "object" && value !== null && "$lte_date" in value) {
          params.set(`${key}.lte`, String(value["$lte_date"]));
        } else if (typeof value === "object" && value !== null && "$contains" in value) {
          params.set(`${key}.cs`, String(value["$contains"]));
        } else {
          params.set(`${key}`, String(value));
        }
      }
    }

    // Order
    if (options.order) {
      params.set("order", options.order);
    }

    // Limit
    if (options.limit) {
      params.set("limit", String(options.limit));
    }

    // Range (pagination)
    if (options.range) {
      const [from, to] = options.range;
      params.set("range", `${from}-${to}`);
      params.set("Range-Unit", "items");
    }

    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const res = await fetch(url, {
      method,
      headers: HEADERS,
      ...(method !== "GET" && method !== "DELETE" && options.json ? { body: JSON.stringify(options.json) } : {}),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { data: null, error: `[${res.status}] ${body.substring(0, 200)}` };
    }

    if (method === "DELETE") {
      return { data: null };
    }

    const data = await res.json();
    return { data };
  } catch (err) {
    console.error(`Erreur Supabase ${method} ${table}:`, err);
    return { data: null, error: `Erreur réseau: ${err instanceof Error ? err.message : "unknown"}` };
  }
}

// ============================================================================
// Fonctions publiques
// ============================================================================

/**
 * Requête SELECT avec filtres PostgREST.
 *
 * Exemple :
 *   dbQuery("documents", { filter: { est_suppile: { $eq: 0 }, type_document: { $eq: "PDF" } }, order: "date_document.desc", limit: 50 })
 */
export async function dbQuery<T = Record<string, unknown>>(
  table: string,
  options: {
    filter?: Record<string, unknown>;
    columns?: string;
    order?: string;
    limit?: number;
    range?: [number, number];
  } = {}
): Promise<T[]> {
  const result = await supabaseRequest<T>("GET", table, options);
  if (result.error) {
    console.error(`dbQuery error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return Array.isArray(result.data) ? result.data : (result.data ? [result.data] : []);
}

/**
 * Requête SELECT avec filtre unique (eq).
 * Retourne un seul objet ou null.
 */
export async function dbGet<T = Record<string, unknown>>(
  table: string,
  column: string,
  value: unknown
): Promise<T | null> {
  const result = await supabaseRequest<T>("GET", table, {
    filter: { [column]: { $eq: value } },
    limit: 1,
  });
  if (result.error) {
    console.error(`dbGet error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  const arr = Array.isArray(result.data) ? result.data : (result.data ? [result.data] : []);
  return arr[0] ?? null;
}

/**
 * INSERT dans une table.
 * Retourne l'objet créé (grâce à Prefer: return=representation).
 */
export async function dbInsert<T = Record<string, unknown>>(
  table: string,
  row: Record<string, unknown>
): Promise<T | null> {
  const result = await supabaseRequest<T>("POST", table, { json: row });
  if (result.error) {
    console.error(`dbInsert error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return Array.isArray(result.data) ? result.data[0] ?? null : result.data;
}

/**
 * UPDATE (PATCH) une ligne par filtre.
 * Retourne les lignes modifiées.
 */
export async function dbUpdate<T = Record<string, unknown>>(
  table: string,
  filter: Record<string, unknown>,
  updates: Record<string, unknown>
): Promise<T[]> {
  const result = await supabaseRequest<T>("PATCH", table, {
    filter,
    json: updates,
  });
  if (result.error) {
    console.error(`dbUpdate error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return Array.isArray(result.data) ? result.data : (result.data ? [result.data] : []);
}

/**
 * DELETE une ligne par filtre.
 */
export async function dbDelete(
  table: string,
  filter: Record<string, unknown>
): Promise<boolean> {
  const result = await supabaseRequest("DELETE", table, { filter });
  if (result.error) {
    console.error(`dbDelete error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return true;
}

/**
 * Requête brute SQL via RPC (fonction stockée).
 * Utile pour les requêtes complexes non supportées par PostgREST.
 *
 * NOTE: Cette fonction nécessite une fonction RPC créée dans Supabase.
 * Pour l'instant, on utilise les filtres PostgREST.
 */
export async function rawQuery<T = Record<string, unknown>>(_sql: string, _params: unknown[] = []): Promise<T[]> {
  throw new Error("rawQuery n'est pas encore implémenté - utiliser dbQuery avec des filtres PostgREST");
}
