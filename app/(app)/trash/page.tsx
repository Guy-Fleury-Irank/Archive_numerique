/**
 * Page Corbeille — documents supprimés temporairement.
 *
 * Affiche les documents mis en corbeille avec leur date de suppression et
 * la date de suppression définitive (J+2 mois).
 *
 * Actions : Restaurer (retire de la corbeille) ou Supprimer définitivement
 * (après purge du fichier R2 et suppression de la ligne D1).
 */

"use client";

import { useEffect, useState } from "react";
import { Trash2, Undo2, AlertTriangle, Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

// ============================================================================
// Types
// ============================================================================

interface TrashedDocument {
  id: number;
  titre: string;
  date_document: string;
  type_document: string;
  niveau_confidentialite: string;
  date_suppression: string;
  date_suppression_definitive: string;
  archive_par: string | null;
}

// ============================================================================
// Composant principal
// ============================================================================

export default function TrashPage() {
  const [documents, setDocuments] = useState<TrashedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoreTarget, setRestoreTarget] = useState<number | null>(null);
  const [permanentTarget, setPermanentTarget] = useState<number | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetchTrash();
  }, []);

  async function fetchTrash() {
    setLoading(true);
    try {
      const res = await fetch("/api/trash");
      if (res.ok) {
        const data = await res.json();
        setDocuments(data);
      }
    } catch {
      toast.error("Erreur", { description: "Impossible de charger la corbeille." });
    } finally {
      setLoading(false);
    }
  }

  async function handleRestore(id: number) {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/trash/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });
      if (res.ok) {
        toast.success("Document restauré");
        setDocuments((prev) => prev.filter((d) => d.id !== id));
      } else {
        toast.error("Erreur", { description: "Impossible de restaurer le document." });
      }
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setActionLoading(false);
      setRestoreTarget(null);
    }
  }

  async function handlePermanentDelete(id: number) {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/trash/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Document supprimé définitivement");
        setDocuments((prev) => prev.filter((d) => d.id !== id));
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error("Erreur", { description: data.error ?? "Impossible de supprimer définitivement." });
      }
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setActionLoading(false);
      setPermanentTarget(null);
    }
  }

  // Calculer le délai restant avant suppression définitive
  function getRemainingDays(dateStr: string): number {
    const now = new Date();
    const purgeDate = new Date(dateStr);
    const diffMs = purgeDate.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Trash2 className="size-6 text-destructive" />
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Corbeille</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Les documents restent en corbeille 2 mois avant suppression définitive.
        </p>
      </div>

      {/* --- Tableau des documents en corbeille --- */}
      <Card className="shadow-sm">
        {loading ? (
          <div className="p-4 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Trash2 className="size-12 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              La corbeille est vide.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Titre</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Mis en corbeille le</TableHead>
                <TableHead>Purge le</TableHead>
                <TableHead>Jours restants</TableHead>
                <TableHead className="w-24">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((doc) => {
                const remaining = getRemainingDays(doc.date_suppression_definitive);
                const isExpired = remaining === 0;
                return (
                  <TableRow key={doc.id}>
                    <TableCell className="max-w-xs truncate font-medium">{doc.titre}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{doc.type_document}</Badge>
                    </TableCell>
                    <TableCell>{new Date(doc.date_suppression).toLocaleDateString("fr-FR")}</TableCell>
                    <TableCell>{new Date(doc.date_suppression_definitive).toLocaleDateString("fr-FR")}</TableCell>
                    <TableCell>
                      <Badge
                        variant={isExpired ? "destructive" : "secondary"}
                        className={isExpired ? "" : "bg-warning/10 text-warning"}
                      >
                        {isExpired ? "Expiré" : `${remaining} jours`}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() => setRestoreTarget(doc.id)}
                          disabled={actionLoading}
                          aria-label="Restaurer le document"
                          title="Restaurer"
                        >
                          <Undo2 className="size-4" />
                        </Button>
                        <Button
                          variant="destructive"
                          size="icon-sm"
                          onClick={() => setPermanentTarget(doc.id)}
                          disabled={actionLoading}
                          aria-label="Supprimer définitivement le document"
                          title="Supprimer définitivement"
                        >
                          <AlertTriangle className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* --- Dialogue de restauration --- */}
      <AlertDialog open={restoreTarget !== null} onOpenChange={(open) => !open && setRestoreTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurer ce document ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le document sera retiré de la corbeille et rendu accessible dans les archives.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => restoreTarget !== null && handleRestore(restoreTarget)}>
              {actionLoading ? "Restauration…" : "Restaurer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* --- Dialogue de suppression définitive --- */}
      <AlertDialog open={permanentTarget !== null} onOpenChange={(open) => !open && setPermanentTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">
              <AlertTriangle className="mr-2 inline size-4" />
              Supprimer définitivement ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Le document et son fichier seront supprimés
              de manière permanente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => permanentTarget !== null && handlePermanentDelete(permanentTarget)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {actionLoading ? "Suppression…" : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
