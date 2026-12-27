"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Code2,
  GitPullRequest,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/lib/store/auth-store";

type Provider = "github" | "google";

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.38-1.33-1.75-1.33-1.75-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.4 11.4 0 0 1 6 0c2.28-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.8 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.58v3h3.88c2.27-2.09 3.54-5.17 3.54-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.44 1.15-4.05 1.15-3.11 0-5.75-2.1-6.69-4.93H1.3v3.1A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.31 14.31A7.2 7.2 0 0 1 4.94 12c0-.8.14-1.58.37-2.31V6.59H1.3A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.3 5.41l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.94 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.3 6.59l4.01 3.1C6.25 6.86 8.89 4.77 12 4.77Z"
      />
    </svg>
  );
}

export default function LandingPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const signIn = useAuthStore((state) => state.signIn);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);
  const [pending, setPending] = useState<Provider | null>(null);
  const [callbackError, setCallbackError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace("/dashboard");
    }
  }, [status, user, router]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("error");
    if (oauthError) {
      setCallbackError(oauthError.replace(/_/g, " "));
    }
  }, []);

  async function handleSignIn(provider: Provider) {
    setPending(provider);
    clearError();
    await signIn(provider);
    setPending(null);
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-5 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading OneDev…</p>
      </div>
    );
  }

  if (status === "authenticated") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-5 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          Opening your dashboard…
        </p>
      </div>
    );
  }

  const shownError = error ?? callbackError;

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(52,211,153,0.16),transparent_65%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_30%,black,transparent)]"
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 sm:px-8">
        <header className="flex h-20 items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary shadow-[0_0_24px_-8px_var(--primary)]">
              <Code2 className="size-5" />
            </span>
            <span className="text-sm font-semibold tracking-tight">
              OneDev
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-[11px] text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" />
            OAuth-only access
          </span>
        </header>

        <main className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" />
              AI-powered repository intelligence
            </span>

            <h1 className="mt-6 text-4xl leading-[1.08] font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[56px]">
              Understand any repo.
              <span className="block bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">
                Review every pull request.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              OneDev maps your repository&apos;s architecture, surfaces concrete
              issues, and reviews pull requests with custom instructions — then
              posts the findings straight to GitHub.
            </p>

            <div className="mt-8 max-w-md space-y-3">
              {shownError ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>Sign in failed: {shownError}</span>
                </div>
              ) : null}

              <Button
                type="button"
                size="lg"
                className="h-11 w-full justify-center bg-zinc-100 text-zinc-950 shadow-none hover:bg-white"
                disabled={pending !== null}
                onClick={() => void handleSignIn("github")}
              >
                {pending === "github" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <GitHubMark className="size-4" />
                )}
                Continue with GitHub
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="h-11 w-full justify-center"
                disabled={pending !== null}
                onClick={() => void handleSignIn("google")}
              >
                {pending === "google" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <GoogleMark className="size-4" />
                )}
                Continue with Google
              </Button>

              <p className="pt-1 text-center text-xs text-muted-foreground">
                No passwords or email sign-up. Sign in securely with GitHub or
                Google.
              </p>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <div
              aria-hidden="true"
              className="absolute -inset-8 rounded-[2rem] bg-primary/10 blur-3xl"
            />
            <div className="relative overflow-hidden rounded-2xl border border-border bg-card/90 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] backdrop-blur">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-rose-400/80" />
                  <span className="size-2.5 rounded-full bg-amber-400/80" />
                  <span className="size-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  analysis / acme/api-gateway
                </span>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Repository health
                    </p>
                    <p className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
                      86<span className="text-base text-muted-foreground">/100</span>
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                    <CheckCircle2 className="size-3.5" />
                    Completed
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>Architecture &amp; risk score</span>
                    <span>86%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full w-[86%] rounded-full bg-gradient-to-r from-emerald-400 to-teal-300" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-border bg-black/25 p-3">
                    <p className="text-[10px] tracking-wider text-muted-foreground uppercase">
                      Modules mapped
                    </p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      14 services
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-black/25 p-3">
                    <p className="text-[10px] tracking-wider text-muted-foreground uppercase">
                      Findings
                    </p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      6 issues
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-border bg-black/25 p-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                      HIGH
                    </span>
                    <span className="truncate text-zinc-300">
                      Unbounded retry loop in gateway proxy
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    src/proxy/retry.ts:42
                  </p>
                  <div className="flex items-center gap-2 border-t border-border/70 pt-2 text-xs">
                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      MEDIUM
                    </span>
                    <span className="truncate text-zinc-300">
                      Auth middleware duplicates token parsing
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>

        <section className="grid gap-3 pb-12 sm:grid-cols-3">
          {[
            {
              icon: BrainCircuit,
              title: "Architecture maps",
              description:
                "Components, data flow, dependencies, entrypoints, and risks extracted from the actual repository snapshot.",
            },
            {
              icon: GitPullRequest,
              title: "PR reviews",
              description:
                "Findings with severity, file and line context, suggested fixes, and an approve or request-changes call.",
            },
            {
              icon: Send,
              title: "GitHub-native delivery",
              description:
                "Post completed reviews back to GitHub with inline comments where lines exist in the diff.",
            },
          ].map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-xl border border-border bg-card/60 p-4 backdrop-blur-sm"
              >
                <Icon className="size-4 text-primary" />
                <h2 className="mt-3 text-sm font-medium text-foreground">
                  {feature.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
