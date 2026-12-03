/**
 * Tableau de bord — Ambassade du Burundi à Moscou.
 *
 * Écran client (use client) car il charge des données dynamiques via
 * des appels API. Affiche 4 cartes KPI + un tableau d'activité récente.
 */

"use client";

import { useEffect, useState } from "react";
import { FileArchive, Lock, FolderOpen, History, Upload } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// ============================================================================
// Types
// ============================================================================

interface KpiData {
  total: number;
  confidentiel: number;
  sans_dossier: number;
  recents: number;
}

interface ActivityRow {
  id: number;
  titre: string;
  type_document: string;
  date_archivage: string;
  archive_par: string;
  niveau_confidentialite: string;
}

// ============================================================================
// Composant principal
// ============================================================================

export default function DashboardPage() {
  const [kpi, setKpi] = useState<KpiData | null>(null);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [kpiRes, actRes] = await Promise.all([
          fetch("/api/dashboard/stats"),
          fetch("/api/dashboard/activity"),
        ]);

        if (kpiRes.ok) setKpi(await kpiRes.json());
        if (actRes.ok) setActivities(await actRes.json());
      } catch (err) {
        console.error("Erreur chargement dashboard :", err);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* En-tête de page */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tableau de bord</h1>
        <p className="text-sm text-muted-foreground">
          Vue d'ensemble de l'archive numérique de l'ambassade.
        </p>
      </div>

      {/* --- Ligne 1 : 4 cartes KPI --- */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total documents"
          value={loading ? "…" : String(kpi?.total ?? 0)}
          icon={FileArchive}
          description="Documents dans l'archive"
        />
        <KpiCard
          title="Confidentiels"
          value={loading ? "…" : String(kpi?.confidentiel ?? 0)}
          icon={Lock}
          description="Documents classifiés"
          accent="warning"
        />
        <KpiCard
          title="Sans dossier"
          value={loading ? "…" : String(kpi?.sans_dossier ?? 0)}
          icon={FolderOpen}
          description="Documents orphelins"
          accent="secondary"
        />
        <KpiCard
          title="Ajoutés cette semaine"
          value={loading ? "…" : String(kpi?.recents ?? 0)}
          icon={History}
          description="7 derniers jours"
          accent="success"
        />
      </div>

      {/* --- Ligne 2 : Tableau d'activité récente --- */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Activité récente</CardTitle>
          <CardDescription>Les 5 derniers documents archivés</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : activities.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <FileArchive className="size-10 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Aucun document archivé. Commencez par déposer votre premier document.
              </p>
              <Button asChild>
                <Link href="/upload">
                  <Upload className="mr-2 size-4" />
                  Archiver un document
                </Link>
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Titre</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Confidentialité</TableHead>
                  <TableHead>Date d&apos;archivage</TableHead>
                  <TableHead>Par</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activities.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.titre}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{row.type_document}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={row.niveau_confidentialite === "CONFIDENTIEL" || row.niveau_confidentialite === "SECRET" ? "destructive" : "outline"}
                      >
                        {row.niveau_confidentialite === "PUBLIC_INTERNE" ? "Public" : row.niveau_confidentialite}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(row.date_archivage)}</TableCell>
                    <TableCell>{row.archive_par || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* --- Ligne 3 : Action rapide --- */}
      <Card className="shadow-sm">
        <CardContent className="flex items-center justify-between py-6">
          <div>
            <h3 className="font-semibold">Archivage rapide</h3>
            <p className="text-sm text-muted-foreground">
              Déposez un document en 2 clics via le formulaire d&apos;archivage.
            </p>
          </div>
          <Button asChild size="lg">
            <Link href="/upload">
              <Upload className="mr-2 size-4" />
              Archiver un document
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// Sous-composants
// ============================================================================

function KpiCard({
  title,
  value,
  icon: Icon,
  description,
  accent,
}: {
  title: string;
  value: string;
  icon: typeof FileArchive;
  description: string;
  accent?: "success" | "warning" | "secondary";
}) {
  const accentBg =
    accent === "success"
      ? "bg-success/10 text-success"
      : accent === "warning"
      ? "bg-warning/10 text-warning"
      : accent === "secondary"
      ? "bg-muted text-muted-foreground"
      : "bg-primary/10 text-primary";

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <div className={cn("flex size-8 items-center justify-center rounded-lg", accentBg)}>
          <Icon className="size-4" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Utilitaires
// ============================================================================

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}
