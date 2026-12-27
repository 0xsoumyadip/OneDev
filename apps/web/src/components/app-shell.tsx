"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Code2,
  FolderGit2,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PlugZap,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/lib/store/auth-store";
import { useToastStore } from "@/lib/store/toast-store";
import { cn, getInitials } from "@/lib/utils";

const navigation = [
  {
    href: "/dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    matches: (pathname: string) => pathname === "/dashboard",
  },
  {
    href: "/installations",
    label: "Installations",
    icon: PlugZap,
    matches: (pathname: string) =>
      pathname === "/installations" || pathname.startsWith("/installations/"),
  },
  {
    href: "/repositories",
    label: "Repositories",
    icon: FolderGit2,
    matches: (pathname: string) =>
      pathname === "/repositories" ||
      pathname.startsWith("/repositories/") ||
      pathname.startsWith("/analyses/") ||
      pathname.startsWith("/pull-requests/") ||
      pathname.startsWith("/reviews/"),
  },
];

function pageTitle(pathname: string): string {
  if (pathname === "/dashboard") return "Overview";
  if (pathname.startsWith("/installations")) return "Installations";
  if (pathname === "/repositories") return "Repositories";
  if (pathname.startsWith("/repositories/")) return "Repository";
  if (pathname.startsWith("/analyses/")) return "Analysis";
  if (pathname.startsWith("/pull-requests/")) return "Pull request";
  if (pathname.startsWith("/reviews/")) return "Review";
  return "OneDev";
}

function SidebarContent({ pathname }: { pathname: string }) {
  return (
    <div className="flex h-full flex-col">
      <Link
        href="/dashboard"
        className="flex items-center gap-3 px-5 py-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <span className="flex size-9 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary shadow-[0_0_24px_-8px_var(--primary)]">
          <Code2 className="size-5" />
        </span>
        <span className="leading-tight">
          <span className="block text-sm font-semibold tracking-tight text-foreground">
            OneDev
          </span>
          <span className="block text-[11px] text-muted-foreground">
            Repository intelligence
          </span>
        </span>
      </Link>

      <div className="px-3">
        <div className="mx-2 h-px bg-border" />
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.18em] text-muted-foreground/70 uppercase">
          Workspace
        </p>
        <nav className="space-y-1">
          {navigation.map((item) => {
            const active = item.matches(pathname);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  active
                    ? "border-primary/20 bg-primary/10 text-primary"
                    : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4">
        <div className="rounded-xl border border-border bg-black/25 p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <Activity className="size-3.5 text-primary" />
            Async pipeline
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            Analyses, reviews, and GitHub posting run in the background worker
            queue.
          </p>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const signOut = useAuthStore((state) => state.signOut);
  const pushToast = useToastStore((state) => state.push);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/");
    }
  }, [status, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      pushToast({ title: "Signed out", variant: "default" });
      router.replace("/");
    } finally {
      setSigningOut(false);
    }
  }

  if (status !== "authenticated" || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-5 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          {status === "loading"
            ? "Checking your session…"
            : "Redirecting to sign in…"}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border bg-sidebar lg:block">
        <SidebarContent pathname={pathname} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative h-full w-64 max-w-[80vw] border-r border-border bg-sidebar shadow-2xl">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close navigation"
              className="absolute top-4 right-3"
              onClick={() => setMobileOpen(false)}
            >
              <X />
            </Button>
            <SidebarContent pathname={pathname} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border/80 bg-background/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open navigation"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <span className="truncate text-sm font-medium text-foreground">
              {pageTitle(pathname)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="max-w-48 truncate text-xs font-medium text-foreground">
                {user.name}
              </p>
              <p className="max-w-48 truncate text-[11px] text-muted-foreground">
                {user.email}
              </p>
            </div>
            <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xs font-semibold text-foreground">
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.image}
                  alt={user.name}
                  className="size-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                getInitials(user.name)
              )}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Sign out"
              title="Sign out"
              disabled={signingOut}
              onClick={handleSignOut}
            >
              {signingOut ? (
                <Loader2 className="animate-spin" />
              ) : (
                <LogOut />
              )}
            </Button>
          </div>
        </header>

        <main className="relative flex-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(52,211,153,0.07),transparent_65%)]"
          />
          <div className="relative mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
