/**
 * Layout protégé — Ambassade du Burundi à Moscou.
 *
 * Affiche la barre latérale (Sidebar) + un en-tête avec le fil d'Ariane,
 * le nom de l'utilisateur et le bouton de déconnexion.
 *
 * Protége l'accès : si l'utilisateur n'est pas authentifié, il est
 * redirigé vers la page de connexion.
 */

"use client";

import { useSession } from "@/components/session-provider";
import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";

/**
 * Layout principal pour toutes les pages protégées.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { loading, user, signOut } = useSession();

  // En attente de la session — écran de chargement
  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="mt-4 text-sm text-muted-foreground">Chargement…</p>
        </div>
      </div>
    );
  }

  // Non authentifié — la page login est gérée séparément
  if (!user) {
    return null; // Le middleware devrait déjà rediriger
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar fixe sur la gauche */}
      <Sidebar />

      {/* Contenu principal avec header + scroll */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header userName={user.name} userRole={user.role_nom} onSignOut={signOut} />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
