"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Archive,
  Database,
  LayoutDashboard,
  LogOut,
  FileArchive,
  FolderOpen,
  Search,
  ScrollText,
  Settings,
  Trash2,
  Upload,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSession } from "@/components/session-provider";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Archive;
  allow?: (permissions: string[]) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/archives", label: "Archives", icon: FileArchive },
  { href: "/upload", label: "Archiver", icon: Upload, allow: (p) => p.includes("documents.upload") },
  {
    href: "/dossiers",
    label: "Dossiers",
    icon: FolderOpen,
    allow: (p) => p.includes("documents.read") || p.includes("folders.manage"),
  },
  { href: "/search", label: "Recherche", icon: Search },
  {
    href: "/trash",
    label: "Corbeille",
    icon: Trash2,
    allow: (p) => p.includes("trash.restore") || p.includes("documents.delete"),
  },
  {
    href: "/audit",
    label: "Journal",
    icon: ScrollText,
    allow: (p) => p.includes("audit.read"),
  },
  {
    href: "/backups",
    label: "Sauvegardes",
    icon: Database,
    allow: (p) => p.includes("backups.manage"),
  },
  {
    href: "/settings",
    label: "Paramètres",
    icon: Settings,
    allow: (p) => p.includes("users.manage") || p.includes("roles.manage"),
  },
];

export function Sidebar() {
  const { user } = useSession();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("sidebar") === "collapsed");
  }, []);

  function toggle() {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("sidebar", next ? "collapsed" : "expanded");
      return next;
    });
  }

  const permissions = user?.permissions ?? [];

  return (
    <aside
      className={cn(
        "hidden h-screen flex-col border-r border-border bg-card transition-all duration-200 md:flex",
        collapsed ? "w-16" : "w-64"
      )}
    >
      <div className="flex h-14 items-center justify-between border-b border-border px-3">
        <Link href="/dashboard" className="flex items-center gap-2">
          <Archive className="size-5 text-primary" />
          {!collapsed && <span className="text-sm font-semibold">Archive</span>}
        </Link>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={toggle}
          aria-label={collapsed ? "Agrandir la barre latérale" : "Réduire la barre latérale"}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </Button>
      </div>

      <Separator />

      <ScrollArea className="flex-1 px-2 py-2">
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.filter((item) => !item.allow || item.allow(permissions)).map((item) => {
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
                <item.icon className="size-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </ScrollArea>

      <Separator />

      <div className="border-t border-border p-3">
        <div className={cn("flex items-center gap-2", collapsed && "justify-center")}>
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {user ? user.nom.charAt(0) : "?"}
          </div>
          {!collapsed && (
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-xs font-medium">{user?.name ?? "…"}</span>
              <span className="truncate text-[10px] text-muted-foreground">{user?.role_nom}</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Se déconnecter"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.assign("/login");
            }}
          >
            <LogOut className="size-4" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
