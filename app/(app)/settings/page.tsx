/**
 * Page Paramètres — gestion des utilisateurs et roles.
 *
 * Onglets : Utilisateurs | Roles.
 * Visible uniquement par les ADMINISTRATEUR.
 */

"use client";

import { useEffect, useState } from "react";
import { Users, Shield, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useSession } from "@/components/session-provider";

// ============================================================================
// Types
// ============================================================================

interface UserRow {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  role_nom: string;
  actif: number;
  date_creation: string;
}

interface PermissionRow {
  id: number;
  code: string;
  libelle: string;
  categorie?: string;
}

interface RoleRow {
  id: number;
  nom: string;
  description: string | null;
  est_systeme: number;
  actif: number;
  utilisateur_count: number;
  permissions?: PermissionRow[];
}

// ============================================================================
// Composant principal
// ============================================================================

export default function SettingsPage() {
  const { user } = useSession();
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [catalogue, setCatalogue] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [showCreateRole, setShowCreateRole] = useState(false);

  // Formulaire de creation utilisateur
  const [newUser, setNewUser] = useState({ nom: "", prenom: "", email: "", mot_de_passe: "", role_id: "" });
  const [creating, setCreating] = useState(false);

  // Formulaire de creation role
  const [newRole, setNewRole] = useState({ nom: "", description: "" });
  const [newRolePerms, setNewRolePerms] = useState<string[]>([]);
  const [creatingRole, setCreatingRole] = useState(false);
  const [editRole, setEditRole] = useState<RoleRow | null>(null);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editDescription, setEditDescription] = useState("");
  const [savingRole, setSavingRole] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editUserRole, setEditUserRole] = useState("");
  const [editUserActif, setEditUserActif] = useState(true);
  const [savingUser, setSavingUser] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [usersRes, rolesRes] = await Promise.all([
        fetch("/api/users"),
        fetch("/api/roles"),
      ]);
      if (usersRes.ok) setUsers(await usersRes.json());
      if (rolesRes.ok) {
        const data = await rolesRes.json();
        setRoles(Array.isArray(data) ? data : (data.roles ?? []));
        setCatalogue(Array.isArray(data?.permissions) ? data.permissions : []);
      }
    } catch {
      toast.error("Erreur", { description: "Impossible de charger les donnees." });
    } finally {
      setLoading(false);
    }
  }

  // --- Utilisateur ---
  async function handleCreateUser() {
    if (!newUser.nom || !newUser.prenom || !newUser.email || !newUser.mot_de_passe || !newUser.role_id) {
      toast.error("Champs requis", { description: "Tous les champs sont obligatoires." });
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      if (res.ok) {
        toast.success("Utilisateur cree");
        setShowCreateUser(false);
        setNewUser({ nom: "", prenom: "", email: "", mot_de_passe: "", role_id: "" });
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error("Erreur", { description: data.error ?? "Impossible de creer l'utilisateur." });
      }
    } catch {
      toast.error("Erreur reseau");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Paramètres</h1>
        <p className="text-sm text-muted-foreground">
          Gestion des utilisateurs et des rôles.
        </p>
      </div>

      {/* Onglets */}
      <div className="flex gap-2 border-b border-border">
        <Button
          variant={tab === "users" ? "default" : "ghost"}
          onClick={() => setTab("users")}
          className="rounded-b-none border-b-2 border-b-transparent data-[state=active]:border-b-primary"
        >
          <Users className="mr-2 size-4" />
          Utilisateurs ({users.length})
        </Button>
        <Button
          variant={tab === "roles" ? "default" : "ghost"}
          onClick={() => setTab("roles")}
          className="rounded-b-none border-b-2 border-b-transparent data-[state=active]:border-b-primary"
        >
          <Shield className="mr-2 size-4" />
          Rôles ({roles.length})
        </Button>
      </div>

      {/* --- Onglet Utilisateurs --- */}
      {tab === "users" && (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Utilisateurs</CardTitle>
              <CardDescription>Liste des comptes de l'ambassade.</CardDescription>
            </div>
            <Button onClick={() => setShowCreateUser(true)} size="sm">
              <Plus className="mr-2 size-4" />
              Nouvel utilisateur
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : users.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucun utilisateur.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Rôle</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Date de création</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.nom} {u.prenom}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{u.role_nom}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.actif === 1 ? "outline" : "destructive"}>
                          {u.actif === 1 ? "Actif" : "Désactivé"}
                        </Badge>
                      </TableCell>
                      <TableCell>{new Date(u.date_creation).toLocaleDateString("fr-FR")}</TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const match = roles.find((r) => r.nom === u.role_nom);
                            setEditUser(u);
                            setEditUserRole(match ? String(match.id) : "");
                            setEditUserActif(u.actif === 1);
                          }}
                        >
                          Modifier
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* --- Onglet Rôles --- */}
      {tab === "roles" && (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle>Rôles</CardTitle>
              <CardDescription>Définition des rôles et permissions.</CardDescription>
            </div>
            <Button onClick={() => setShowCreateRole(true)} size="sm">
              <Plus className="mr-2 size-4" />
              Nouveau rôle
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : roles.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucun rôle.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Utilisateurs</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roles.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.nom}</TableCell>
                      <TableCell className="max-w-xs truncate">{r.description || "—"}</TableCell>
                      <TableCell>{r.utilisateur_count}</TableCell>
                      <TableCell>
                        <Badge variant={r.est_systeme === 1 ? "secondary" : "outline"}>
                          {r.est_systeme === 1 ? "Système" : "Personnalisé"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditRole(r);
                            setEditDescription(r.description ?? "");
                            setEditPerms((r.permissions ?? []).map((p) => p.code));
                          }}
                        >
                          Modifier
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* --- Dialog : nouvel utilisateur --- */}
      <AlertDialog open={showCreateUser} onOpenChange={(open) => !open && setShowCreateUser(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nouvel utilisateur</AlertDialogTitle>
            <AlertDialogDescription>
              Créez un compte pour un membre de l'ambassade.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <Label>Nom</Label>
                <Input value={newUser.nom} onChange={(e) => setNewUser((p) => ({ ...p, nom: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-2">
                <Label>Prénom</Label>
                <Input value={newUser.prenom} onChange={(e) => setNewUser((p) => ({ ...p, prenom: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label>E-mail</Label>
              <Input type="email" value={newUser.email} onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Mot de passe</Label>
              <Input type="password" value={newUser.mot_de_passe} onChange={(e) => setNewUser((p) => ({ ...p, mot_de_passe: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Rôle</Label>
              <select
                value={newUser.role_id}
                onChange={(e) => setNewUser((p) => ({ ...p, role_id: e.target.value }))}
                className="flex h-10 rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Sélectionner un rôle</option>
                {roles.filter((r) => r.actif === 1).map((r) => (
                  <option key={r.id} value={r.id}>{r.nom}</option>
                ))}
              </select>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleCreateUser}>
              {creating ? "Création…" : "Créer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* --- Dialog : nouveau rôle --- */}
      <AlertDialog open={showCreateRole} onOpenChange={(open) => !open && setShowCreateRole(false)}>
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Nouveau rôle</AlertDialogTitle>
            <AlertDialogDescription>
              Créez un rôle personnalisé avec des permissions spécifiques.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Nom du rôle</Label>
              <Input value={newRole.nom} onChange={(e) => setNewRole((p) => ({ ...p, nom: e.target.value }))} placeholder="ex: DIRECTEUR" />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Description</Label>
              <Input value={newRole.description} onChange={(e) => setNewRole((p) => ({ ...p, description: e.target.value }))} placeholder="Usage prévu…" />
            </div>
            <div className="flex flex-col gap-2">
              {catalogue.map((perm) => (
                <label key={perm.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={newRolePerms.includes(perm.code)}
                    onChange={(e) =>
                      setNewRolePerms((current) =>
                        e.target.checked ? [...current, perm.code] : current.filter((code) => code !== perm.code)
                      )
                    }
                  />
                  <span>{perm.libelle}</span>
                </label>
              ))}
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={async () => {
              if (!newRole.nom) return;
              setCreatingRole(true);
              try {
                const res = await fetch("/api/roles", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ ...newRole, permissions: newRolePerms }),
                });
                if (res.ok) {
                  toast.success("Rôle créé");
                  setShowCreateRole(false);
                  setNewRole({ nom: "", description: "" });
                  setNewRolePerms([]);
                  fetchData();
                } else {
                  const data = await res.json().catch(() => ({}));
                  toast.error("Erreur", { description: data.error });
                }
              } catch {
                toast.error("Erreur réseau");
              } finally {
                setCreatingRole(false);
              }
            }}>
              {creatingRole ? "Création…" : "Créer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={editRole !== null} onOpenChange={(open) => !open && setEditRole(null)}>
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Modifier {editRole?.nom}</AlertDialogTitle>
            <AlertDialogDescription>
              {editRole?.est_systeme === 1
                ? "Rôle système : la description peut changer, pas les permissions."
                : "Cochez les permissions de ce rôle."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Description</Label>
              <Input value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
            </div>
            {editRole?.est_systeme !== 1 && (
              <div className="flex flex-col gap-2">
                {catalogue.map((perm) => (
                  <label key={perm.code} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editPerms.includes(perm.code)}
                      onChange={(e) =>
                        setEditPerms((current) =>
                          e.target.checked ? [...current, perm.code] : current.filter((code) => code !== perm.code)
                        )
                      }
                    />
                    <span>{perm.libelle}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!editRole) return;
                setSavingRole(true);
                try {
                  const res = await fetch("/api/roles", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      id: editRole.id,
                      description: editDescription,
                      permissions: editPerms,
                    }),
                  });
                  if (res.ok) {
                    toast.success("Rôle mis à jour");
                    setEditRole(null);
                    fetchData();
                  } else {
                    const data = await res.json().catch(() => ({}));
                    toast.error("Erreur", { description: data.error });
                  }
                } catch {
                  toast.error("Erreur réseau");
                } finally {
                  setSavingRole(false);
                }
              }}
            >
              {savingRole ? "Enregistrement…" : "Enregistrer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={editUser !== null} onOpenChange={(open) => !open && setEditUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {editUser ? `${editUser.prenom} ${editUser.nom}` : "Compte"}
            </AlertDialogTitle>
            <AlertDialogDescription>Changez le rôle ou désactivez le compte.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Rôle</Label>
              <select
                value={editUserRole}
                onChange={(e) => setEditUserRole(e.target.value)}
                className="flex h-10 rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Sélectionner un rôle</option>
                {roles.filter((r) => r.actif === 1).map((r) => (
                  <option key={r.id} value={r.id}>{r.nom}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editUserActif}
                onChange={(e) => setEditUserActif(e.target.checked)}
              />
              Compte actif
            </label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!editUser || !editUserRole) return;
                setSavingUser(true);
                try {
                  const res = await fetch("/api/users", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      id: editUser.id,
                      role_id: Number(editUserRole),
                      actif: editUserActif ? 1 : 0,
                    }),
                  });
                  if (res.ok) {
                    toast.success("Compte mis à jour");
                    setEditUser(null);
                    fetchData();
                  } else {
                    const data = await res.json().catch(() => ({}));
                    toast.error("Erreur", { description: data.error });
                  }
                } catch {
                  toast.error("Erreur réseau");
                } finally {
                  setSavingUser(false);
                }
              }}
            >
              {savingUser ? "Enregistrement…" : "Enregistrer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
