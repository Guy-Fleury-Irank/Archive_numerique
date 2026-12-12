/**
 * Page d'archivage — formulaire en 2 étapes.
 *
 * Étape 1 : Zone de glisser-déposer ou sélection de fichier.
 * Étape 2 : Formulaire de métadonnées (titre, date, type, confidentialité…).
 * Le bouton "Enregistrer dans l'archive" est désactivé tant que les champs
 * obligatoires ne sont pas remplis.
 */

"use client";

import { useState, useRef, useEffect, FormEvent, ChangeEvent } from "react";
import { FileArchive, Upload, X, Check } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useSession } from "@/components/session-provider";

// ============================================================================
// Types
// ============================================================================

interface UploadState {
  file: File | null;
  preview: string | null;
}

interface FormData {
  titre: string;
  date_document: string;
  type_document: "PDF" | "WORD" | "EXCEL" | "IMAGE";
  niveau_confidentialite: "PUBLIC_INTERNE" | "CONFIDENTIEL" | "SECRET";
  expediteur: string;
  destinataire: string;
  reference: string;
  mots_cles: string;
  description: string;
}

// ============================================================================
// Composant principal
// ============================================================================

export default function UploadPage() {
  const { user } = useSession();
  const router = useRouter();
  const canManageFolders = user?.permissions?.includes("folders.manage") ?? false;

  const [dossiers, setDossiers] = useState<{ id: number; nom: string; statut?: string }[]>([]);
  const [dossierId, setDossierId] = useState("");
  const [nouveauDossier, setNouveauDossier] = useState("");

  const [step, setStep] = useState<1 | 2>(1);
  const [upload, setUpload] = useState<UploadState>({ file: null, preview: null });
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState<FormData>({
    titre: "",
    date_document: new Date().toISOString().split("T")[0],
    type_document: "PDF",
    niveau_confidentialite: "PUBLIC_INTERNE",
    expediteur: "",
    destinataire: "",
    reference: "",
    mots_cles: "",
    description: "",
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/dossiers")
      .then((res) => (res.ok ? res.json() : []))
      .then((rows) => setDossiers(Array.isArray(rows) ? rows.filter((row) => row.statut !== "CLOS") : []))
      .catch(() => setDossiers([]));
  }, []);

  // ========================================================================
  // Gestion du fichier (étape 1)
  // ========================================================================

  function handleFileSelected(file: File) {
    // Validation de type
    const allowedTypes = [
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

    const ext = file.name.split(".").pop()?.toUpperCase();
    const typeOk = allowedTypes.includes(file.type) || (ext ? ["PDF", "WORD", "EXCEL", "IMAGE"].includes(ext) : false);

    if (!typeOk) {
      toast.error("Type de fichier non supporté", {
        description: "Seuls les PDF, WORD, EXCEL et IMAGE sont acceptés.",
      });
      return;
    }

    // Validation de taille (max 50 Mo)
    if (file.size > 50 * 1024 * 1024) {
      toast.error("Fichier trop volumineux", {
        description: "La taille maximale est de 50 Mo.",
      });
      return;
    }

    setUpload({ file, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null });

    // Pré-remplir le titre avec le nom du fichier
    const nom = file.name.replace(/\.[^.]+$/, "");
    setFormData((prev) => ({ ...prev, titre: nom }));

    setStep(2);
    toast.success("Fichier sélectionné", {
      description: `Renseignez les métadonnées pour archivage.`,
    });
  }

  // Glisser-déposer
  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileSelected(files[0]);
    }
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileSelected(files[0]);
    }
  }

  function removeFile() {
    setUpload({ file: null, preview: null });
    setStep(1);
    setFormData((prev) => ({ ...prev, titre: "" }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // ========================================================================
  // Gestion du formulaire (étape 2)
  // ========================================================================

  function handleChange(field: keyof FormData, value: string) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Effacer l'erreur si le champ est modifié
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!formData.titre.trim()) newErrors.titre = "Le titre est requis.";
    if (!formData.date_document) newErrors.date_document = "La date est requise.";
    if (!formData.type_document) newErrors.type_document = "Le type est requis.";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate() || !upload.file) return;

    setSubmitting(true);

    try {
      // Étape A : upload du fichier vers R2
      const formDataUpload = new FormData();
      formDataUpload.append("file", upload.file);

      const uploadRes = await fetch("/api/documents/upload", {
        method: "POST",
        body: formDataUpload,
      });

      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        throw new Error(errData.error ?? "Erreur lors de l'upload du fichier");
      }

      const uploadResult = await uploadRes.json() as { chemin_fichier: string; taille: number };

      let dossier_id: number | null = dossierId ? Number(dossierId) : null;
      if (nouveauDossier.trim() && canManageFolders) {
        const folderRes = await fetch("/api/dossiers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nom: nouveauDossier.trim() }),
        });
        if (!folderRes.ok) throw new Error("Impossible de créer le dossier");
        const folder = await folderRes.json();
        dossier_id = Number(folder.id);
      }

      // Étape B : création des métadonnées
      const metaRes = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          chemin_fichier: uploadResult.chemin_fichier,
          taille: uploadResult.taille,
          dossier_id,
        }),
      });

      if (!metaRes.ok) {
        await fetch(`/api/documents/upload?key=${encodeURIComponent(uploadResult.chemin_fichier)}`, {
          method: "DELETE",
        });
        const errData = await metaRes.json().catch(() => ({}));
        throw new Error(errData.error ?? "Erreur lors de l'enregistrement des métadonnées");
      }

      toast.success("Document archivé", {
        description: `"${formData.titre}" a été ajouté à l'archive.`,
      });

      router.push("/archives");
      router.refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erreur inconnue lors de l'archivage.";
      toast.error("Échec de l'archivage", { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  // ========================================================================
  // Rendu
  // ========================================================================

  const isSubmitEnabled =
    formData.titre.trim() &&
    formData.date_document &&
    formData.type_document &&
    upload.file &&
    !submitting;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs">
            Étape {step}/2
          </Badge>
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Archiver un document</h1>
        <p className="text-sm text-muted-foreground">
          Déposez un fichier, renseignez ses métadonnées, puis enregistrez.
        </p>
      </div>

      {/* ================================================================== */}
      {/* ÉTAPE 1 : Zone de dépôt                                           */}
      {/* ================================================================== */}
      {step === 1 && (
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div
              ref={dropRef}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center gap-4 rounded-lg border-2 border-dashed border-border p-12 transition-colors hover:border-primary hover:bg-primary/5"
              role="button"
              tabIndex={0}
              aria-label="Zone de dépôt de fichier"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
              }}
            >
              <Upload className="size-12 text-muted-foreground" />
              <div className="text-center">
                <p className="text-sm font-medium">
                  Glissez-déposez votre fichier ici, ou{" "}
                  <span className="text-primary underline">parcourir</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  PDF, WORD, EXCEL, IMAGE — Max 50 Mo
                </p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.webp"
              onChange={handleInputChange}
              className="hidden"
              aria-hidden="true"
            />
          </CardContent>
        </Card>
      )}

      {/* ================================================================== */}
      {/* ÉTAPE 2 : Formulaire de métadonnées                                */}
      {/* ================================================================== */}
      {step === 2 && upload.file && (
        <form onSubmit={handleSubmit}>
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Métadonnées du document</CardTitle>
              <CardDescription>
                Renseignez les champs obligatoires (*) pour archivage.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Fichier sélectionné */}
              <div className="flex items-center gap-3 rounded-md bg-muted p-3">
                <FileArchive className="size-5 text-primary" />
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium">{upload.file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(upload.file.size / 1024).toFixed(1)} Ko
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={removeFile}
                  aria-label="Retour à l'étape 1"
                >
                  <X className="size-4" />
                </Button>
              </div>

              {/* Prévisualisation image */}
              {upload.preview && (
                <div className="rounded-md border border-border overflow-hidden">
                  <img src={upload.preview} alt="Aperçu" className="max-h-48 w-full object-contain" />
                </div>
              )}

              {/* Champs obligatoires */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 flex flex-col gap-2">
                  <Label htmlFor="titre">
                    Titre <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="titre"
                    value={formData.titre}
                    onChange={(e) => handleChange("titre", e.target.value)}
                    placeholder="Titre du document"
                    aria-label="Titre du document"
                    className={errors.titre ? "border-destructive" : ""}
                  />
                  {errors.titre && <p className="text-xs text-destructive">{errors.titre}</p>}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="date_document">
                    Date du document <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="date_document"
                    type="date"
                    value={formData.date_document}
                    onChange={(e) => handleChange("date_document", e.target.value)}
                    aria-label="Date du document"
                    className={errors.date_document ? "border-destructive" : ""}
                  />
                  {errors.date_document && <p className="text-xs text-destructive">{errors.date_document}</p>}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="type_document">
                    Type <span className="text-destructive">*</span>
                  </Label>
                  <select
                    id="type_document"
                    value={formData.type_document}
                    onChange={(e) => handleChange("type_document", e.target.value)}
                    className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="Type de document"
                  >
                    <option value="PDF">PDF</option>
                    <option value="WORD">WORD</option>
                    <option value="EXCEL">EXCEL</option>
                    <option value="IMAGE">IMAGE</option>
                  </select>
                </div>

                <div className="sm:col-span-2 flex flex-col gap-2">
                  <Label htmlFor="confidentialite">Niveau de confidentialité</Label>
                  <select
                    id="confidentialite"
                    value={formData.niveau_confidentialite}
                    onChange={(e) => handleChange("niveau_confidentialite", e.target.value)}
                    className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="Niveau de confidentialité"
                  >
                    <option value="PUBLIC_INTERNE">Public interne</option>
                    <option value="CONFIDENTIEL">Confidentiel</option>
                    <option value="SECRET">Secret</option>
                  </select>
                </div>

                <div className="sm:col-span-2 flex flex-col gap-2">
                  <Label htmlFor="dossier">Dossier virtuel</Label>
                  <select
                    id="dossier"
                    value={dossierId}
                    onChange={(e) => setDossierId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="Dossier virtuel"
                  >
                    <option value="">Aucun dossier</option>
                    {dossiers.map((dossier) => (
                      <option key={dossier.id} value={dossier.id}>
                        {dossier.nom}
                      </option>
                    ))}
                  </select>
                  {canManageFolders && (
                    <Input
                      value={nouveauDossier}
                      onChange={(e) => setNouveauDossier(e.target.value)}
                      placeholder="Ou créer un dossier (nom)"
                      aria-label="Nouveau dossier"
                    />
                  )}
                </div>

                {/* Champs optionnels */}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="expediteur">Expéditeur</Label>
                  <Input
                    id="expediteur"
                    value={formData.expediteur}
                    onChange={(e) => handleChange("expediteur", e.target.value)}
                    placeholder="Nom de l'expéditeur"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="destinataire">Destinataire</Label>
                  <Input
                    id="destinataire"
                    value={formData.destinataire}
                    onChange={(e) => handleChange("destinataire", e.target.value)}
                    placeholder="Nom du destinataire"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-col gap-2">
                  <Label htmlFor="reference">Référence diplomatique</Label>
                  <Input
                    id="reference"
                    value={formData.reference}
                    onChange={(e) => handleChange("reference", e.target.value)}
                    placeholder="ex: AMB/MOS/2025/042"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-col gap-2">
                  <Label htmlFor="mots_cles">Mots-clés (séparés par des virgules)</Label>
                  <Input
                    id="mots_cles"
                    value={formData.mots_cles}
                    onChange={(e) => handleChange("mots_cles", e.target.value)}
                    placeholder="ex: traité, coopération, défense"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-col gap-2">
                  <Label htmlFor="description">Description</Label>
                  <textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => handleChange("description", e.target.value)}
                    rows={3}
                    placeholder="Description optionnelle du document…"
                    className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring resize-none"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Boutons d'action */}
          <div className="mt-6 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={removeFile} disabled={submitting}>
              Annuler
            </Button>
            <Button type="submit" disabled={!isSubmitEnabled || submitting} aria-label="Enregistrer dans l'archive">
              {submitting ? (
                "Enregistrement…"
              ) : (
                <>
                  <Check className="mr-2 size-4" />
                  Enregistrer dans l'archive
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
