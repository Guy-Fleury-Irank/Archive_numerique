/**
 * Page de connexion — Ambassade du Burundi à Moscou.
 *
 * Formulaire simple avec e-mail et mot de passe, basé sur shadcn/ui.
 * Envoie les identifiants au route handler `/api/auth/login`.
 * Redirige vers le tableau de bord en cas de succès.
 */

"use client";

import { useState, FormEvent } from "react";
import { FileArchiveIcon, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const DEMO = [
  { role: "Ambassadeur", email: "ambassadeur@ambassade-bi.moscou", password: "Archive-Mission-2026" },
  { role: "Secrétaire", email: "secretaire@ambassade-bi.moscou", password: "Archive-Bureau-2026" },
  { role: "Administrateur", email: "admin@ambassade-bi.moscou", password: "Archive-Admin-2026" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);

    if (!email.trim() || !password.trim()) {
      toast.error("Champs requis", { description: "Veuillez remplir tous les champs." });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (response.ok) {
        toast.success("Connecté", { description: "Bienvenue dans l'archive numérique." });
        window.location.assign("/dashboard");
      } else {
        const data = await response.json();
        toast.error("Échec de la connexion", {
          description: data.error ?? "E-mail ou mot de passe incorrect.",
        });
        setLoading(false);
      }
    } catch {
      toast.error("Erreur réseau", { description: "Impossible de joindre le serveur." });
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <p className="text-sm font-medium tracking-wide">République du Burundi</p>
        <div className="max-w-md">
          <h1 className="text-4xl font-bold tracking-tight">Archive numérique</h1>
          <p className="mt-4 text-sm leading-relaxed text-primary-foreground/80">
            Ambassade du Burundi à Moscou. Les documents restent privés, et chacun ne voit que ce que son rôle autorise.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/70">Usage interne</p>
      </section>
      <section className="flex items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-lg bg-primary">
            <FileArchiveIcon className="size-5 text-primary-foreground" />
          </div>
          <CardTitle className="text-xl">Archivage Ambassade</CardTitle>
          <CardDescription>Connectez-vous pour accéder aux archives</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Adresse e-mail</Label>
              <Input
                id="email"
                type="email"
                placeholder="prenom.nom@ambassade-bi.moscou"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
                autoComplete="email"
                aria-label="Adresse e-mail"
                disabled={loading}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Mot de passe</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                aria-label="Mot de passe"
                disabled={loading}
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full" disabled={loading} aria-label="Se connecter">
              {loading ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Connexion en cours…
                </>
              ) : (
                "Se connecter"
              )}
            </Button>
            <div className="w-full border-t border-border pt-4">
              <p className="mb-2 text-xs text-muted-foreground">Comptes de démonstration</p>
              <div className="flex flex-col gap-2">
                {DEMO.map((compte) => (
                  <Button
                    key={compte.email}
                    type="button"
                    variant="outline"
                    className="w-full justify-start"
                    disabled={loading}
                    onClick={() => {
                      setEmail(compte.email);
                      setPassword(compte.password);
                    }}
                  >
                    Entrer comme {compte.role}
                  </Button>
                ))}
              </div>
            </div>
          </CardFooter>
        </form>
      </Card>
      </section>
    </main>
  );
}
