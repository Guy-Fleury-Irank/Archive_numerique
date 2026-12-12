/**
 * En-tête principal — Ambassade du Burundi à Moscou.
 *
 * Contient le fil d'Ariane (breadcrumb), la recherche globale (futur),
 * et le menu utilisateur avec déconnexion.
 */

"use client";

import { Archive, Database, FileArchive, FolderOpen, LayoutDashboard, LogOut, Menu, ScrollText, Search, Settings, Trash2, Upload, User } from "lucide-react";
import Link from "next/link";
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSession } from "@/components/session-provider";
import { usePathname } from "next/navigation";
import { useState } from "react";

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
  dossiers: "Dossiers",
  search: "Recherche",
  trash: "Corbeille",
  audit: "Journal",
  backups: "Sauvegardes",
  settings: "Paramètres",
  profil: "Profil",
};

const MOBILE_NAV = [
  { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/archives", label: "Archives", icon: FileArchive },
  { href: "/upload", label: "Archiver", icon: Upload, allow: (p: string[]) => p.includes("documents.upload") },
  { href: "/dossiers", label: "Dossiers", icon: FolderOpen, allow: (p: string[]) => p.includes("documents.read") || p.includes("folders.manage") },
  { href: "/search", label: "Recherche", icon: Search },
  { href: "/trash", label: "Corbeille", icon: Trash2, allow: (p: string[]) => p.includes("trash.restore") || p.includes("documents.delete") },
  { href: "/audit", label: "Journal", icon: ScrollText, allow: (p: string[]) => p.includes("audit.read") },
  { href: "/backups", label: "Sauvegardes", icon: Database, allow: (p: string[]) => p.includes("backups.manage") },
  { href: "/settings", label: "Paramètres", icon: Settings, allow: (p: string[]) => p.includes("users.manage") || p.includes("roles.manage") },
  { href: "/profil", label: "Profil", icon: User },
];

function getBreadcrumb(currentPath: string): string {
  const segment = currentPath.split("/")[1] ?? "";
  return PATH_LABELS[segment] ?? currentPath;
}

export function Header({ userName, userRole, onSignOut }: HeaderProps) {
  const pathname = usePathname();
  const breadcrumb = getBreadcrumb(pathname);
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const permissions = user?.permissions ?? [];

  return (
    <header className="flex h-14 items-center border-b border-border bg-card px-4">
      <Sheet open={open} onOpenChange={setOpen}>
        <Button variant="ghost" size="icon-sm" className="mr-2 md:hidden" aria-label="Ouvrir le menu" onClick={() => setOpen(true)}>
          <Menu className="size-4" />
        </Button>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="border-b border-border">
            <SheetTitle className="flex items-center gap-2">
              <Archive className="size-4 text-primary" />
              Archive
            </SheetTitle>
          </SheetHeader>
          <nav className="flex flex-col gap-1 p-3">
            {MOBILE_NAV.filter((item) => !item.allow || item.allow(permissions)).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-accent"
              >
                <item.icon className="size-4" />
                {item.label}
              </Link>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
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
          <DropdownMenuItem asChild>
            <Link href="/profil">
              <User className="mr-2 size-4" />
              Profil
            </Link>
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
