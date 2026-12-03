/**
 * Barre de navigation latérale — Ambassade du Burundi à Moscou.
 *
 * Collapsible sur desktop (rétrécissement vers icônes), drawer sur mobile
 * via un menu hamburger. Navigation basée sur les liens Next.js.
 *
 * Élément : Logo + 5 items (Dashboard, Archives, Recherche, Corbeille,
 * Paramètres — ce dernier visible uniquement pour les administrateurs).
 */

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Archive,
  LayoutDashboard,
  FileArchive,
  Menu,
  Search,
  Settings,
  Trash2,
  X,
  CircleDot,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSession } from "@/components/session-provider";

// ============================================================================
// Configuration de la navigation
// ============================================================================

interface NavItem {
  href: string;
  label: string;
  icon: typeof Archive;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/archives", label: "Archives", icon: FileArchive },
  { href: "/search", label: "Recherche", icon: Search },
  { href: "/trash", label: "Corbeille", icon: Trash2 },
  { href: "/settings", label: "Paramètres", icon: Settings, adminOnly: true },
];

// ============================================================================
// Composant Sidebar (state interne)
// ============================================================================

export function Sidebar() {
  const { user } = useSession();
  const pathname = usePathname();
  const isCollapsed = typeof window !== "undefined" && localStorage.getItem("sidebar") === "collapsed";

  return (
    <aside
      className={cn(
        "flex h-screen flex-col border-r border-border bg-card transition-all duration-200",
        isCollapsed ? "w-16" : "w-64"
      )}
    >
      {/* --- En-tête avec logo et bouton collapse --- */}
      <div className="flex h-14 items-center justify-between border-b border-border px-3">
        {!isCollapsed && (
          <Link href="/dashboard" className="flex items-center gap-2">
            <Archive className="size-5 text-primary" />
            <span className="text-sm font-semibold">Archive</span>
          </Link>
        )}
        {isCollapsed && (
          <Link href="/dashboard" className="flex items-center justify-center">
            <Archive className="size-5 text-primary" />
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => {
            const next = !isCollapsed;
            localStorage.setItem("sidebar", next ? "collapsed" : "expanded");
          }}
          aria-label={isCollapsed ? "Agrandir la barre latérale" : "Réduire la barre latérale"}
        >
          {isCollapsed ? <CircleDot className="size-4" /> : <X className="size-4" />}
        </Button>
      </div>

      <Separator />

      {/* --- Navigation --- */}
      <ScrollArea className="flex-1 px-2 py-2">
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS
            .filter((item) => !item.adminOnly || user?.role_nom === "ADMINISTRATEUR")
            .map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <item.icon className="size-4 flex-shrink-0" />
                  {!isCollapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
        </nav>
      </ScrollArea>

      <Separator />

      {/* --- Pied de page avec infos utilisateur --- */}
      <div className="border-t border-border p-3">
        <div className={cn("flex items-center gap-2", isCollapsed && "justify-center")}>
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {user ? user.nom.charAt(0) : "?"}
          </div>
          {!isCollapsed && (
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-medium">{user?.name ?? "…"}</span>
              <span className="truncate text-[10px] text-muted-foreground">{user?.role_nom}</span>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
