/**
 * Dépôt d'un fichier dans Supabase Storage.
 * La métadonnée est créée ensuite par POST /api/documents.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { dbGet } from "@/lib/supabase-db";
import {
  STORAGE_BUCKET,
  getSupabaseAdmin,
  isSafeStorageKey,
  removeStorageObject,
} from "@/lib/storage";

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

function generateStorageKey(fileName: string): string {
  const rawExt = fileName.split(".").pop() ?? "bin";
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}/${month}/${crypto.randomUUID()}.${ext}`;
}

async function requireUploader(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return null;
  if (!(await hasPermission(user, "documents.upload"))) return null;
  return user;
}

export async function POST(request: NextRequest) {
  const user = await requireUploader(request);
  if (!user) return NextResponse.json({ error: "Permission refusee" }, { status: 403 });

  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json({ error: "Requete invalide" }, { status: 400 });
  }

  const file = body.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Aucun fichier fourni" }, { status: 400 });
  }

  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "Type de fichier non supporte" }, { status: 400 });
  }

  const maxSize = 50 * 1024 * 1024;
  if (file.size > maxSize) {
    return NextResponse.json({ error: "Fichier trop volumineux (max 50 Mo)" }, { status: 400 });
  }

  try {
    const key = generateStorageKey(file.name);
    const { error: uploadError } = await getSupabaseAdmin()
      .storage.from(STORAGE_BUCKET)
      .upload(key, await file.arrayBuffer(), {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Erreur upload Supabase :", uploadError);
      return NextResponse.json({ error: "Erreur lors du stockage du fichier" }, { status: 500 });
    }

    return NextResponse.json({ chemin_fichier: key, taille: file.size });
  } catch (err) {
    console.error("Erreur upload :", err);
    return NextResponse.json({ error: "Erreur lors du stockage du fichier" }, { status: 500 });
  }
}

/**
 * Retire un fichier déposé si la création des métadonnées a échoué.
 * Refusé dès qu'un document pointe déjà vers cette clé.
 */
export async function DELETE(request: NextRequest) {
  const user = await requireUploader(request);
  if (!user) return NextResponse.json({ error: "Permission refusee" }, { status: 403 });

  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!isSafeStorageKey(key)) {
    return NextResponse.json({ error: "Cle invalide" }, { status: 400 });
  }

  const used = await dbGet("documents", "chemin_fichier", key);
  if (used) return NextResponse.json({ error: "Fichier deja archive" }, { status: 409 });

  try {
    await removeStorageObject(key);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Erreur nettoyage fichier:", err);
    return NextResponse.json({ error: "Impossible de retirer le fichier" }, { status: 500 });
  }
}
