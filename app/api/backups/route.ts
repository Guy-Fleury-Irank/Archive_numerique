/**
 * Sauvegardes manuelles.
 * REUSSIE n'est écrit qu'après dépôt du ZIP dans le seau.
 */

import { NextRequest, NextResponse } from "next/server";
import { dbQuery, dbInsert, dbUpdate } from "@/lib/supabase-db";
import { getAuthenticatedUser, hasPermission } from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { downloadStorageObject, uploadStorageObject } from "@/lib/storage";
import { zipStore } from "@/lib/zip-store";

async function requireManager(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  const user = await getAuthenticatedUser(token);
  if (!user || Number(user.actif) !== 1) return { user: null, status: 401 as const };
  if (!(await hasPermission(user, "backups.manage"))) return { user: null, status: 403 as const };
  return { user, status: 200 as const };
}

export async function GET(request: NextRequest) {
  const { user, status } = await requireManager(request);
  if (!user) {
    return NextResponse.json(
      { error: status === 403 ? "Permission refusee" : "Non authentifie" },
      { status }
    );
  }

  try {
    const rows = await dbQuery<{
      id: number;
      date_sauvegarde: string;
      type: string;
      chemin: string | null;
      statut: string;
      taille: number;
      utilisateur_id: number | null;
    }>("sauvegardes", {
      columns: "id,date_sauvegarde,type,chemin,statut,taille,utilisateur_id",
      order: "date_sauvegarde.desc",
      limit: 50,
    });
    return NextResponse.json(rows);
  } catch (err) {
    console.error("Erreur sauvegardes:", err);
    return NextResponse.json({ error: "Erreur lors du chargement" }, { status: 500 });
  }
}

/**
 * Construit une archive ZIP (métadonnées + fichiers) et ne marque REUSSIE
 * qu'une fois l'objet écrit dans le seau.
 */
export async function POST(request: NextRequest) {
  const { user, status } = await requireManager(request);
  if (!user) {
    return NextResponse.json(
      { error: status === 403 ? "Permission refusee" : "Non authentifie" },
      { status }
    );
  }

  const created = await dbInsert<{ id: number }>("sauvegardes", {
    type: "MANUELLE",
    statut: "EN_COURS",
    taille: 0,
    chemin: null,
    utilisateur_id: user.id,
  });
  const backupId = Number(created?.id);
  if (!backupId) {
    return NextResponse.json({ error: "Impossible d'ouvrir la sauvegarde" }, { status: 500 });
  }

  try {
    const docs = await dbQuery<{
      id: number;
      titre: string;
      chemin_fichier: string;
      type_document: string;
      date_document: string;
      niveau_confidentialite: string;
      est_supprime: number;
    }>("documents", {
      columns: "id,titre,chemin_fichier,type_document,date_document,niveau_confidentialite,est_supprime",
      filter: { est_supprime: { $eq: 0 } },
      order: "id.asc",
      limit: 500,
    });

    const manifest: {
      date: string;
      documents: typeof docs;
      fichiers: { id: number; nom: string }[];
      manquants: number[];
      omis_taille: number[];
    } = {
      date: new Date().toISOString(),
      documents: docs,
      fichiers: [],
      manquants: [],
      omis_taille: [],
    };

    const files: { name: string; data: Uint8Array }[] = [];
    let used = 0;
    const cap = 40 * 1024 * 1024;

    for (const doc of docs) {
      if (used >= cap) {
        manifest.omis_taille.push(doc.id);
        continue;
      }
      const file = await downloadStorageObject(doc.chemin_fichier);
      if (!file) {
        manifest.manquants.push(doc.id);
        continue;
      }
      const bytes = new Uint8Array(file.bytes);
      if (used + bytes.length > cap) {
        manifest.omis_taille.push(doc.id);
        continue;
      }
      const ext = doc.chemin_fichier.split(".").pop() || "bin";
      const nom = `fichiers/${doc.id}.${ext.replace(/[^a-z0-9]/gi, "")}`;
      files.push({ name: nom, data: bytes });
      manifest.fichiers.push({ id: doc.id, nom });
      used += bytes.length;
    }

    files.unshift({
      name: "manifest.json",
      data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
    });

    const zip = zipStore(files);
    const now = new Date();
    const key = `backups/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.zip`;
    await uploadStorageObject(key, zip, "application/zip");

    await dbUpdate("sauvegardes", { id: { $eq: backupId } }, {
      statut: "REUSSIE",
      chemin: key,
      taille: zip.length,
    });
    await dbInsert("journal_audit", {
      action: "backups.export",
      details: `Sauvegarde ${backupId} : ${zip.length} octets, ${manifest.fichiers.length} fichiers`,
      utilisateur_id: user.id,
    });

    return NextResponse.json({ id: backupId, statut: "REUSSIE", taille: zip.length, chemin: key }, { status: 201 });
  } catch (err) {
    console.error("Erreur export sauvegarde:", err);
    await dbUpdate("sauvegardes", { id: { $eq: backupId } }, { statut: "ECHEC" }).catch(() => undefined);
    return NextResponse.json({ error: "La sauvegarde a echoue" }, { status: 500 });
  }
}
