/**
 * Demandes de sauvegarde. Aucun fichier n'est copié pour l'instant.
 */

"use client";

import { useEffect, useState } from "react";
import { Database } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";

interface BackupRow {
  id: number;
  date_sauvegarde: string;
  type: string;
  statut: string;
  taille: number;
  chemin: string | null;
}

export default function BackupsPage() {
  const [rows, setRows] = useState<BackupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);

  async function load() {
    const res = await fetch("/api/backups");
    if (res.status === 403) {
      toast.error("Accès refusé");
      return [];
    }
    if (!res.ok) throw new Error("chargement");
    return res.json();
  }

  useEffect(() => {
    load()
      .then((data) => setRows(Array.isArray(data) ? data : []))
      .catch(() => toast.error("Sauvegardes indisponibles"))
      .finally(() => setLoading(false));
  }, []);

  async function ask() {
    setAsking(true);
    try {
      const res = await fetch("/api/backups", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error("Demande refusée", { description: data.error });
        return;
      }
      toast.success("Sauvegarde écrite", { description: "Le fichier ZIP est prêt à télécharger." });
      const data = await load();
      setRows(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Erreur réseau");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Sauvegardes</h1>
          <p className="text-sm text-muted-foreground">
            Une sauvegarde réussie est un fichier ZIP dans le stockage privé.
          </p>
        </div>
        <Button onClick={ask} disabled={asking}>
          {asking ? "Écriture…" : "Lancer une sauvegarde"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="size-4" />
            Historique
          </CardTitle>
          <CardDescription>REUSSIE signifie que le ZIP a bien été écrit. ECHEC : rien à télécharger.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune demande.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Taille</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{new Date(row.date_sauvegarde).toLocaleString("fr-FR")}</TableCell>
                    <TableCell>{row.type}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{row.statut}</Badge>
                    </TableCell>
                    <TableCell>{row.taille}</TableCell>
                    <TableCell>
                      {row.statut === "REUSSIE" ? (
                        <Button size="sm" variant="outline" asChild>
                          <a href={`/api/backups/${row.id}/download`}>Télécharger</a>
                        </Button>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
