/**
 * Page Recherche — moteur de recherche avance.
 *
 * Filtres combines : mot-cle, date (de/à), type, niveau de confidentialite,
 * expediteur, destinataire. Affichage en tableau avec pagination future.
 */

"use client";

import { useEffect, useState, FormEvent } from "react";
import { Search as SearchIcon, FileArchive, Calendar, Filter } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";

// ============================================================================
// Types
// ============================================================================

interface SearchResult {
  id: number;
  titre: string;
  date_document: string;
  date_archivage: string;
  type_document: string;
  niveau_confidentialite: string;
  expediteur: string | null;
  destinataire: string | null;
  reference: string | null;
  mots_cles: string | null;
  archive_par: string | null;
}

// ============================================================================
// Composant principal
// ============================================================================

export default function SearchPage() {
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Filtres
  const [q, setQ] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [typeDoc, setTypeDoc] = useState("");
  const [confLevel, setConfLevel] = useState("");
  const [expediteur, setExpediteur] = useState("");

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setHasSearched(true);
    setLoading(true);

    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (dateFrom) params.set("date_debut", dateFrom);
      if (dateTo) params.set("date_fin", dateTo);
      if (typeDoc) params.set("type", typeDoc);
      if (confLevel) params.set("confidentialite", confLevel);
      if (expediteur) params.set("expediteur", expediteur);

      const res = await fetch(`/api/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setResults(Array.isArray(data) ? data : (data.documents ?? []));
      }
    } catch {
      // erreur reseau
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    setQ("");
    setDateFrom("");
    setDateTo("");
    setTypeDoc("");
    setConfLevel("");
    setExpediteur("");
    setHasSearched(false);
    setResults([]);
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Recherche</h1>
        <p className="text-sm text-muted-foreground">
          Recherchez dans les documents archives par multiple criteres.
        </p>
      </div>

      {/* --- Formulaire de recherche --- */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Filter className="size-4" />
            Filtres
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="flex flex-col gap-4">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-border bg-background px-4 py-2">
              <SearchIcon className="size-4 text-muted-foreground" />
              <Input
                placeholder="Mot-cle dans le titre…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="border-0 px-0 shadow-none focus-visible:ring-0"
                aria-label="Mot-cle"
              />
              <Button type="submit" size="sm">
                Rechercher
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
              <div className="flex flex-col gap-2">
                <Label className="text-xs">Date debut</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-xs">Date fin</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-xs">Type</Label>
                <select
                  value={typeDoc}
                  onChange={(e) => setTypeDoc(e.target.value)}
                  className="flex h-10 rounded-md border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Tous</option>
                  <option value="PDF">PDF</option>
                  <option value="WORD">WORD</option>
                  <option value="EXCEL">EXCEL</option>
                  <option value="IMAGE">IMAGE</option>
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-xs">Confidentialite</Label>
                <select
                  value={confLevel}
                  onChange={(e) => setConfLevel(e.target.value)}
                  className="flex h-10 rounded-md border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Tous</option>
                  <option value="PUBLIC_INTERNE">Public</option>
                  <option value="CONFIDENTIEL">Confidentiel</option>
                  <option value="SECRET">Secret</option>
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <Label className="text-xs">Expediteur</Label>
                <Input value={expediteur} onChange={(e) => setExpediteur(e.target.value)} placeholder="Nom…" />
              </div>
              <div className="flex items-end">
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Reinitialiser
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* --- Resultats --- */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle>Resultats</CardTitle>
          <CardDescription>
            {hasSearched && `${results.length} document${results.length > 1 ? "s" : ""} trouve${results.length > 1 ? "s" : ""}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : hasSearched && results.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <FileArchive className="size-12 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Aucun resultat. Essayez de modifier vos filtres.
              </p>
            </div>
          ) : hasSearched ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Titre</TableHead>
                  <TableHead>Date doc.</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Confid.</TableHead>
                  <TableHead>Exp./Dest.</TableHead>
                  <TableHead>Référence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="max-w-xs truncate font-medium">{doc.titre}</TableCell>
                    <TableCell>{new Date(doc.date_document).toLocaleDateString("fr-FR")}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{doc.type_document}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={doc.niveau_confidentialite !== "PUBLIC_INTERNE" ? "destructive" : "outline"}
                      >
                        {doc.niveau_confidentialite === "PUBLIC_INTERNE" ? "Public" : doc.niveau_confidentialite === "CONFIDENTIEL" ? "Confidentiel" : "Secret"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {doc.expediteur}
                      {doc.expediteur && doc.destinataire ? " / " : ""}
                      {doc.destinataire}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{doc.reference || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
              <SearchIcon className="size-12" />
              <p className="text-sm">Entrez un mot-cle ou des filtres pour rechercher.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
