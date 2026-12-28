"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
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
    href: "/repositories",
    label: "Repositories",
    icon: FolderGit2,
    matches: (pathname: string) =>
      pathname === "/repositories" ||
      pathname.startsWith("/repositories/") ||
      pathname.startsWith("/pull-requests/") ||
      pathname.startsWith("/reviews/"),
  },
  {
    href: "/installations",
    label: "Installations",
    icon: PlugZap,
    matches: (pathname: string) =>
      pathname === "/installations" || pathname.startsWith("/installations/"),
  },
];

function pageTitle(pathname: string): string {
  if (pathname === "/dashboard") return "Overview";
  if (pathname === "/repositories") return "Repositories";
  if (pathname.startsWith("/repositories/")) return "Repository";
  if (pathname.startsWith("/pull-requests/")) return "Pull request";
  if (pathname.startsWith("/reviews/")) return "Review";
  if (pathname.startsWith("/installations")) return "Installations";
  return "OneDev";
}

function Avatar({
  name,
  image,
  className,
}: {
  name: string;
  image?: string | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-[10px] font-semibold text-foreground",
        className,
      )}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt={name}
          className="size-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}

function SidebarContent({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const pushToast = useToastStore((state) => state.push);
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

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

  return (
    <div className="flex h-full flex-col">
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="flex h-14 items-center gap-2.5 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Code2 className="size-4" />
        </span>
        <span className="text-sm font-semibold tracking-tight text-foreground">
          OneDev
        </span>
      </Link>

      <nav className="flex-1 space-y-0.5 px-2 py-2">
        {navigation.map((item) => {
          const active = item.matches(pathname);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                active
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {user ? (
        <div className="border-t border-border p-2">
          <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
            <Avatar name={user.name} image={user.image} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-foreground">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user.email}
              </p>
            </div>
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
        </div>
      ) : null}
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
        <p className="text-[13px] text-muted-foreground">
          {status === "loading"
            ? "Checking your session…"
            : "Redirecting to sign in…"}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-border bg-sidebar lg:block">
        <SidebarContent pathname={pathname} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative h-full w-60 max-w-[80vw] border-r border-border bg-sidebar shadow-xl">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close navigation"
              className="absolute top-3.5 right-3"
              onClick={() => setMobileOpen(false)}
            >
              <X />
            </Button>
            <SidebarContent
              pathname={pathname}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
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
            <span className="truncate text-[13px] font-medium text-foreground">
              {pageTitle(pathname)}
            </span>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <Avatar name={user.name} image={user.image} />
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

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
