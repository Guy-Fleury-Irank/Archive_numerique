/**
 * Route API — Upload de fichier vers Supabase Storage (/api/documents/upload).
 *
 * Reçoit un fichier en `multipart/form-data`, le stocke dans le bucket
 * Supabase et renvoie le chemin (clé de stockage) et la taille.
 * Remplace R2 pour l'hébergement gratuit de fichiers.
 * Requiert une session valide.
 */

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyToken, SESSION_COOKIE_NAME } from "@/lib/auth";

// ============================================================================
// Configuration Supabase
// ============================================================================

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("SUPABASE_URL et SUPABASE_KEY sont requis — vérifier le fichier .env.local");
}

// Utiliser la clé service_role côté serveur (contourne les RLS)
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Nom du bucket Supabase (créé dans l'étape 2 du guide)
const STORAGE_BUCKET = "documents";

/**
 * Génère un chemin unique pour le fichier.
 * Format : annee/mois/uuid.ext
 */
function generateStorageKey(fileName: string): string {
  const ext = fileName.split(".").pop() ?? "";
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const uuid = crypto.randomUUID();
  return `${year}/${month}/${uuid}.${ext}`;
}

/**
 * Liste des types MIME acceptés.
 */
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

// ============================================================================
// Route POST
// ============================================================================

export async function POST(request: NextRequest) {
  // Vérification de session
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  await verifyToken(sessionCookie);

  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const file = body.get("file") as File | null;
  if (!file) {
    return NextResponse.json({ error: "Aucun fichier fourni" }, { status: 400 });
  }

  // Validation du type MIME
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return NextResponse.json(
      { error: "Type de fichier non supporté" },
      { status: 400 }
    );
  }

  // Validation de la taille (max 50 Mo)
  const MAX_SIZE = 50 * 1024 * 1024; // 50 Mo en octets
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: "Fichier trop volumineux (max 50 Mo)" },
      { status: 400 }
    );
  }

  try {
    const key = generateStorageKey(file.name);

    // Upload vers Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(key, await file.arrayBuffer(), {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Erreur upload Supabase :", uploadError);
      return NextResponse.json(
        { error: "Erreur lors du stockage du fichier" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      chemin_fichier: key,
      taille: file.size,
    });
  } catch (err) {
    console.error("Erreur upload :", err);
    return NextResponse.json(
      { error: "Erreur lors du stockage du fichier" },
      { status: 500 }
    );
  }
}
