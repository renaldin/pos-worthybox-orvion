"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight, Clock, LogOut, Menu, Monitor, Moon, ShieldX, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { DropdownMenu } from "radix-ui";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/dialog";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { useMounted, useSettings } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { cn, initials } from "@/lib/utils";
import { homePath, useAuth } from "@/stores/auth";
import type { User } from "@/types";
import { NAV, requiredPermission } from "./nav";

function Brand({ collapsed }: { collapsed?: boolean }) {
  const { data: settings } = useSettings();
  return (
    <div className={cn("flex h-16 items-center gap-3 px-4", collapsed && "justify-center px-0")}>
      {settings?.store_logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={settings.store_logo_url} alt="" className="size-9 shrink-0 rounded-xl object-cover" />
      ) : (
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[oklch(0.6_0.2_300)] font-bold text-white shadow-sm">
          {initials(settings?.store_name ?? "POS")}
        </div>
      )}
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-tight">{settings?.store_name ?? "POS Kasir"}</p>
          <p className="text-xs text-muted-foreground">Point of Sales</p>
        </div>
      )}
    </div>
  );
}

function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const can = useAuth((s) => s.can);
  useAuth((s) => s.user);
  const current = pathname.endsWith("/") ? pathname : pathname + "/";

  // pilih item dengan href terpanjang yang cocok (agar /stok/masuk tidak ikut menyalakan /stok)
  const allHrefs = NAV.flatMap((g) => g.items.map((i) => i.href));
  const activeHref = allHrefs.filter((h) => current.startsWith(h)).sort((a, b) => b.length - a.length)[0];

  return (
    <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 pb-6" aria-label="Menu utama">
      {NAV.map((group) => {
        const items = group.items.filter((i) => !i.permission || can(i.permission));
        if (!items.length) return null;
        return (
          <div key={group.label}>
            {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">{group.label}</p>}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const active = item.href === activeHref;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                        collapsed && "justify-center px-0",
                      )}
                    >
                      {active && <motion.span layoutId="nav-active" className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary" />}
                      <item.icon className="size-[18px] shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Icon = !mounted ? Monitor : theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const label = !mounted ? "Tema" : theme === "light" ? "Mode terang" : theme === "dark" ? "Mode gelap" : "Ikuti sistem";
  return (
    <Button variant="ghost" size="icon" onClick={() => setTheme(next)} aria-label={`Tema: ${label}. Klik untuk ganti`} title={label}>
      <Icon />
    </Button>
  );
}

function UserMenu({ user }: { user: User }) {
  const router = useRouter();
  const qc = useQueryClient();
  const logout = useAuth((s) => s.logout);

  const doLogout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      /* token mungkin sudah tidak valid */
    }
    logout();
    qc.clear();
    toast.success("Anda telah logout.");
    router.replace("/login/");
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" className="flex cursor-pointer items-center gap-2 rounded-xl p-1 pr-2 transition-colors hover:bg-accent" aria-label="Menu profil">
          {user.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatar_url} alt="" className="size-8 rounded-lg object-cover" />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-xs font-bold text-primary">{initials(user.name)}</span>
          )}
          <span className="hidden text-left md:block">
            <span className="block max-w-32 truncate text-sm font-semibold leading-tight">{user.name}</span>
            <span className="block text-xs text-muted-foreground">{user.roles?.join(", ")}</span>
          </span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-56 rounded-xl border bg-card p-1.5 shadow-[var(--shadow-pop)] data-[state=open]:animate-[fade-in_120ms_ease-out]">
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild>
            <Link href="/profil/" className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent">
              <UserRound className="size-4" /> Profil Saya
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={doLogout} className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-destructive outline-none data-[highlighted]:bg-destructive-soft">
            <LogOut className="size-4" /> Keluar
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ShiftBadge({ user }: { user: User }) {
  const can = useAuth((s) => s.can);
  if (!can("pos.access")) return null;
  const open = !!user.active_shift;
  return (
    <Link
      href="/shift/"
      className={cn(
        "hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors sm:inline-flex",
        open ? "bg-success-soft text-success" : "bg-warning-soft text-warning hover:brightness-95",
      )}
    >
      <Clock className="size-3.5" />
      {open ? "Shift aktif" : "Shift belum dibuka"}
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { token, user, hydrated, setUser } = useAuth();
  const can = useAuth((s) => s.can);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("pos-sidebar") === "1");
    } catch {
      /* abaikan */
    }
  }, []);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("pos-sidebar", c ? "0" : "1");
      } catch {
        /* abaikan */
      }
      return !c;
    });
  };

  // Guard: belum login → ke /login
  React.useEffect(() => {
    if (hydrated && !token) {
      router.replace(`/login/?next=${encodeURIComponent(pathname)}`);
    }
  }, [hydrated, token, pathname, router]);

  // Sinkronkan profil & permission terbaru dari server
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api.get<{ data: User }>("/auth/me")).data.data,
    enabled: hydrated && !!token,
    staleTime: 60_000,
  });
  React.useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);
  React.useEffect(() => {
    if (me.error) toast.error(errorMessage(me.error));
  }, [me.error]);

  if (!hydrated || !token || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner className="size-8" />
      </div>
    );
  }

  const required = requiredPermission(pathname);
  const allowed = !required || can(required);

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar desktop */}
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 lg:flex", collapsed ? "w-[72px]" : "w-64")}>
        <Brand collapsed={collapsed} />
        <SidebarNav collapsed={collapsed} />
        <div className="border-t p-3">
          <Button variant="ghost" size="sm" className={cn("w-full text-muted-foreground", collapsed ? "justify-center" : "justify-start")} onClick={toggleCollapsed} aria-label={collapsed ? "Perluas sidebar" : "Lipat sidebar"}>
            {collapsed ? <ChevronsRight /> : <ChevronsLeft />}
            {!collapsed && "Lipat menu"}
          </Button>
        </div>
      </aside>

      {/* Sidebar HP/tablet = drawer */}
      <Drawer open={mobileOpen} onOpenChange={setMobileOpen} title="Menu navigasi">
        <Brand />
        <SidebarNav onNavigate={() => setMobileOpen(false)} />
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-md sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Buka menu">
            <Menu />
          </Button>
          <div className="flex-1" />
          <ShiftBadge user={user} />
          <ThemeToggle />
          <UserMenu user={user} />
        </header>

        <main className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
              {allowed ? (
                children
              ) : (
                <EmptyState
                  icon={ShieldX}
                  title="Akses ditolak"
                  description="Anda tidak memiliki izin untuk membuka halaman ini. Hubungi Owner/Admin bila memerlukan akses."
                  action={
                    <Button asChild>
                      <Link href={homePath(user)}>Kembali ke beranda</Link>
                    </Button>
                  }
                  className="py-24"
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
