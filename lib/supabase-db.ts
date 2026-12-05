/**
 * Couche d'accès à la base Supabase (PostgreSQL via PostgREST).
 *
 * Les variables SUPABASE_URL et SUPABASE_KEY sont lues au moment de
 * l'appel, pas au chargement du module, pour que le build puisse
 * s'exécuter sans fichier d'environnement.
 */

const HEADERS_BASE = {
  "Content-Type": "application/json",
  Accept: "application/json",
  Prefer: "return=representation",
};

function credentials(): { base: string; key: string } {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL et SUPABASE_KEY doivent être définis");
  }
  return {
    base: url.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, ""),
    key,
  };
}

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

export interface QueryOptions {
  filter?: Record<string, unknown>;
  columns?: string;
  order?: string;
  limit?: number;
  range?: [number, number];
  /** Filtre PostgREST `or=(...)`, parenthèses incluses. */
  or?: string;
  /** Filtre PostgREST `and=(...)`, parenthèses incluses. */
  and?: string;
}

// ============================================================================
// Construction des filtres
// ============================================================================

function applyFilter(params: URLSearchParams, filter: Record<string, unknown>) {
  const add = (column: string, expression: string) => {
    params.append(column, expression);
  };

  for (const [key, value] of Object.entries(filter)) {
    if (key.includes(".")) {
      const dot = key.indexOf(".");
      const column = key.slice(0, dot);
      const op = key.slice(dot + 1);
      if (value === null || value === undefined) add(column, "is.null");
      else if (op === "cs") {
        const term = String(value).replace(/[*%,()\\]/g, " ").trim();
        add(column, `ilike.*${term}*`);
      } else add(column, `${op}.${value}`);
      continue;
    }

    if (value === null || value === undefined) {
      add(key, "is.null");
      continue;
    }

    if (typeof value === "object") {
      const spec = value as Record<string, unknown>;
      if ("$eq" in spec) {
        add(key, spec.$eq === null || spec.$eq === undefined ? "is.null" : `eq.${spec.$eq}`);
      } else if ("$neq" in spec) add(key, `neq.${spec.$neq}`);
      else if ("$gte" in spec) add(key, `gte.${spec.$gte}`);
      else if ("$lte" in spec) add(key, `lte.${spec.$lte}`);
      else if ("$gte_date" in spec) add(key, `gte.${spec.$gte_date}`);
      else if ("$lte_date" in spec) add(key, `lte.${spec.$lte_date}`);
      else if ("$ilike" in spec) add(key, `ilike.${spec.$ilike}`);
      else if ("$in" in spec && Array.isArray(spec.$in) && spec.$in.length > 0) {
        add(key, `in.(${spec.$in.join(",")})`);
      }
      continue;
    }

    add(key, `eq.${value}`);
  }
}

async function supabaseRequest<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  table: string,
  options: QueryOptions & { json?: Record<string, unknown> } = {}
): Promise<{ data: T | T[] | null; error?: string }> {
  try {
    const { base, key } = credentials();
    let url = `${base}/rest/v1/${table}`;
    const params = new URLSearchParams();

    if (options.columns) params.set("select", options.columns);
    if (options.filter) applyFilter(params, options.filter);
    if (options.or) params.set("or", options.or);
    if (options.and) params.set("and", options.and);
    if (options.order) params.set("order", options.order);
    if (options.limit) params.set("limit", String(options.limit));

    if (params.toString()) url += `?${params.toString()}`;

    const headers: Record<string, string> = {
      ...HEADERS_BASE,
      apikey: key,
      Authorization: `Bearer ${key}`,
    };
    if (options.range) {
      const [from, to] = options.range;
      headers.Range = `${from}-${to}`;
      headers["Range-Unit"] = "items";
    }

    const res = await fetch(url, {
      method,
      headers,
      ...(method !== "GET" && method !== "DELETE" && options.json
        ? { body: JSON.stringify(options.json) }
        : {}),
    });

    if (res.status === 416) return { data: [] };

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { data: null, error: `[${res.status}] ${body.substring(0, 300)}` };
    }

    if (method === "DELETE" || res.status === 204) return { data: null };

    const text = await res.text();
    if (!text) return { data: null };
    return { data: JSON.parse(text) as T | T[] };
  } catch (err) {
    console.error(`Erreur Supabase ${method} ${table}:`, err);
    return { data: null, error: `Erreur réseau: ${err instanceof Error ? err.message : "unknown"}` };
  }
}

function asArray<T>(data: T | T[] | null): T[] {
  if (Array.isArray(data)) return data;
  return data ? [data] : [];
}

/**
 * Liste des lignes d'une table.
 */
export async function dbQuery<T = Record<string, unknown>>(
  table: string,
  options: QueryOptions = {}
): Promise<T[]> {
  const result = await supabaseRequest<T>("GET", table, options);
  if (result.error) {
    console.error(`dbQuery error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return asArray(result.data);
}

/**
 * Une seule ligne, ou null.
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
  return asArray(result.data)[0] ?? null;
}

/**
 * Insertion. Renvoie la ligne créée, ou null.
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
  return asArray(result.data)[0] ?? null;
}

/**
 * Mise à jour des lignes qui correspondent au filtre.
 */
export async function dbUpdate<T = Record<string, unknown>>(
  table: string,
  filter: Record<string, unknown>,
  updates: Record<string, unknown>
): Promise<T[]> {
  const result = await supabaseRequest<T>("PATCH", table, { filter, json: updates });
  if (result.error) {
    console.error(`dbUpdate error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return asArray(result.data);
}

/**
 * Suppression des lignes qui correspondent au filtre.
 */
export async function dbDelete(table: string, filter: Record<string, unknown>): Promise<boolean> {
  const result = await supabaseRequest("DELETE", table, { filter });
  if (result.error) {
    console.error(`dbDelete error [${table}]:`, result.error);
    throw new Error(result.error);
  }
  return true;
}
