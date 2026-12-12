"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useSession } from "@/components/session-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface Dossier {
  id: number;
  nom: string;
  description: string | null;
  statut: string;
  date_creation: string;
}

export default function DossiersPage() {
  const { user } = useSession();
  const canManage = user?.permissions.includes("folders.manage") ?? false;
  const [rows, setRows] = useState<Dossier[]>([]);
  const [loading, setLoading] = useState(true);
  const [nom, setNom] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editNom, setEditNom] = useState("");

  async function load() {
    const res = await fetch("/api/dossiers");
    if (res.ok) setRows(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, []);

  async function createFolder() {
    setSaving(true);
    try {
      const res = await fetch("/api/dossiers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nom, description }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Dossier non créé", { description: data.error });
        return;
      }
      toast.success("Dossier créé");
      setNom("");
      setDescription("");
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function patch(id: number, body: Record<string, string>) {
    const res = await fetch(`/api/dossiers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error("Modification refusée", { description: data.error });
      return;
    }
    toast.success("Dossier mis à jour");
    await load();
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dossiers</h1>
        <p className="text-sm text-muted-foreground">
          Classement virtuel. Un document peut rester sans dossier.
        </p>
      </div>

      {canManage && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Nouveau dossier</CardTitle>
            <CardDescription>Le dossier est ouvert dès sa création.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="nom">Nom</Label>
              <Input id="nom" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Courrier 2026" />
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="description">Description</Label>
              <Input id="description" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <Button onClick={createFolder} disabled={saving || !nom.trim()}>
              {saving ? "Création…" : "Créer"}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Dossiers existants</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
          {!loading && rows.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucun dossier pour le moment.</p>
          )}
          {rows.map((row) => (
            <div key={row.id} className="flex flex-col gap-3 rounded-md border border-border p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{row.nom}</p>
                  <Badge variant={row.statut === "CLOS" ? "secondary" : "default"}>
                    {row.statut === "CLOS" ? "Clos" : "En cours"}
                  </Badge>
                </div>
                {row.description && <p className="truncate text-sm text-muted-foreground">{row.description}</p>}
              </div>
              {canManage && (
                <div className="flex gap-2">
                  {editing === row.id ? (
                    <>
                      <Input value={editNom} onChange={(e) => setEditNom(e.target.value)} aria-label="Nouveau nom" />
                      <Button
                        size="sm"
                        onClick={() => {
                          if (editNom.trim() && editNom.trim() !== row.nom) patch(row.id, { nom: editNom.trim() });
                          setEditing(null);
                        }}
                      >
                        Enregistrer
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditing(row.id);
                        setEditNom(row.nom);
                      }}
                    >
                      Renommer
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => patch(row.id, { statut: row.statut === "CLOS" ? "EN_COURS" : "CLOS" })}
                  >
                    {row.statut === "CLOS" ? "Rouvrir" : "Clore"}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
