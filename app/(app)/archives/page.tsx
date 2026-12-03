/**
 * Page Archives — liste complète des documents.
 *
 * Tableau avec colonnes : Titre, Date, Type, Confidentialité, Propriétaire, Actions.
 * Barre de recherche sticky avec filtres (date, type, confidentialité).
 */

"use client";

import { useEffect, useState, FormEvent } from "react";
import { FileArchive, Lock, Search, MoreHorizontal, Download, Trash2, Pencil } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

// ============================================================================
// Types
// ============================================================================

interface DocumentRow {
  id: number;
  titre: string;
  date_document: string;
  type_document: string;
  niveau_confidentialite: string;
  archive_par: string | null;
  date_archivage: string;
}

// ============================================================================
// Composant principal
// ============================================================================

export default function ArchivesPage() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>("");
  const [filterConf, setFilterConf] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchDocuments();
  }, []);

  async function fetchDocuments() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      if (filterType) params.set("type", filterType);
      if (filterConf) params.set("conf", filterConf);

      const res = await fetch(`/api/documents?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(data);
      }
    } catch {
      toast.error("Erreur", { description: "Impossible de charger les archives." });
    } finally {
      setLoading(false);
    }
  }

  // Recherche déclenchée par bouton (évite trop d'appels API)
  function handleSearch(e: FormEvent) {
    e.preventDefault();
    fetchDocuments();
  }

  async function handleDelete(id: number) {
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ est_supprime: true }),
      });
      if (res.ok) {
        toast.success("Document mis à la corbeille");
        setDocuments((prev) => prev.filter((d) => d.id !== id));
      } else {
        toast.error("Erreur", { description: "Impossible de mettre le document à la corbeille." });
      }
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  // Filtrage côté client pour les lignes affichées
  const filtered = documents.filter((doc) => {
    if (filterType && doc.type_document !== filterType) return false;
    if (filterConf && doc.niveau_confidentialite !== filterConf) return false;
    return true;
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Archives</h1>
        <p className="text-sm text-muted-foreground">Consultez et gérez les documents archivés.</p>
      </div>

      {/* --- Barre de recherche + Filtres --- */}
      <Card className="shadow-sm">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
          {/* Champ de recherche */}
          <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2">
            <Search className="size-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher par titre…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1"
              aria-label="Rechercher"
            />
            <Button type="submit" size="sm">
              Rechercher
            </Button>
          </form>

          {/* Filtres dropdown */}
          <div className="flex gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              aria-label="Filtrer par type"
            >
              <option value="">Tous types</option>
              <option value="PDF">PDF</option>
              <option value="WORD">WORD</option>
              <option value="EXCEL">EXCEL</option>
              <option value="IMAGE">IMAGE</option>
            </select>

            <select
              value={filterConf}
              onChange={(e) => setFilterConf(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-sm"
              aria-label="Filtrer par confidentialité"
            >
              <option value="">Tous niveaux</option>
              <option value="PUBLIC_INTERNE">Public</option>
              <option value="CONFIDENTIEL">Confidentiel</option>
              <option value="SECRET">Secret</option>
            </select>

            <Button variant="outline" size="sm" onClick={() => { setFilterType(""); setFilterConf(""); setSearch(""); fetchDocuments(); }}>
              Réinitialiser
            </Button>
          </div>
        </div>
      </Card>

      {/* --- Tableau des documents --- */}
      <Card className="shadow-sm">
        {loading ? (
          <div className="p-4 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <FileArchive className="size-12 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Aucun document trouvé. Essayez d'ajuster vos filtres.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Titre</TableHead>
                <TableHead>Date doc.</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Confidentialité</TableHead>
                <TableHead>Propriétaire</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell className="max-w-xs truncate font-medium">{doc.titre}</TableCell>
                  <TableCell>{new Date(doc.date_document).toLocaleDateString("fr-FR")}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{doc.type_document}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {(doc.niveau_confidentialite === "CONFIDENTIEL" || doc.niveau_confidentialite === "SECRET") && (
                        <Lock className="size-3" />
                      )}
                      <Badge
                        variant={
                          doc.niveau_confidentialite === "PUBLIC_INTERNE" ? "outline" : "destructive"
                        }
                      >
                        {doc.niveau_confidentialite === "PUBLIC_INTERNE"
                          ? "Public"
                          : doc.niveau_confidentialite === "CONFIDENTIEL"
                          ? "Confidentiel"
                          : "Secret"}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>{doc.archive_par || "—"}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Actions">
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem>
                          <Download className="mr-2 size-4" />
                          Télécharger
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Pencil className="mr-2 size-4" />
                          Modifier
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => setDeleteTarget(doc.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="mr-2 size-4" />
                          Corbeille
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* --- Dialogue de confirmation de suppression --- */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mettre à la corbeille ?</AlertDialogTitle>
            <AlertDialogDescription>
              Ce document sera déplacé vers la corbeille et sera supprimé définitivement
              après 2 mois. Cette action est réversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget !== null && handleDelete(deleteTarget)}>
              {deleting ? "Suppression…" : "Confirmer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
