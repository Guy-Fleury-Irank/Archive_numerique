/**
 * En-tête principal — Ambassade du Burundi à Moscou.
 *
 * Contient le fil d'Ariane (breadcrumb), la recherche globale (futur),
 * et le menu utilisateur avec déconnexion.
 */

"use client";

import { LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { usePathname } from "next/navigation";

interface HeaderProps {
  userName: string;
  userRole: string;
  onSignOut: () => Promise<void>;
}

/** Traduction des chemins en labels lisibles. */
const PATH_LABELS: Record<string, string> = {
  dashboard: "Tableau de bord",
  archives: "Archives",
  upload: "Archiver",
  search: "Recherche",
  trash: "Corbeille",
  audit: "Journal",
  backups: "Sauvegardes",
  settings: "Paramètres",
};

function getBreadcrumb(currentPath: string): string {
  const segment = currentPath.split("/")[1] ?? "";
  return PATH_LABELS[segment] ?? currentPath;
}

export function Header({ userName, userRole, onSignOut }: HeaderProps) {
  const pathname = usePathname();
  const breadcrumb = getBreadcrumb(pathname);

  return (
    <header className="flex h-14 items-center border-b border-border bg-card px-4">
      {/* Fil d'Ariane */}
      <div className="flex-1">
        <nav className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Accueil</span>
          <span className="mx-2">/</span>
          <span>{breadcrumb}</span>
        </nav>
      </div>

      <Separator orientation="vertical" className="mx-2 h-6" />

      {/* Menu utilisateur */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="gap-2" aria-label="Menu utilisateur">
            <div className="flex size-6 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              {userName.charAt(0)}
            </div>
            <span className="hidden text-sm sm:inline">{userName}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>
            <div className="flex flex-col">
              <span className="text-sm">{userName}</span>
              <span className="text-xs text-muted-foreground">{userRole}</span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled>
            <User className="mr-2 size-4" />
            Profil
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onSignOut()} className="text-destructive focus:text-destructive">
            <LogOut className="mr-2 size-4" />
            Déconnexion
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
