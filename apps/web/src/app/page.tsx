"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BrainCircuit,
  Code2,
  GitPullRequest,
  Loader2,
  Send,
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

const features = [
  {
    icon: BrainCircuit,
    title: "Architecture maps",
    description:
      "Components, data flow, dependencies, and risks extracted from the actual repository snapshot.",
  },
  {
    icon: GitPullRequest,
    title: "Pull request reviews",
    description:
      "Findings with severity, file and line context, suggested fixes, and a clear recommendation.",
  },
  {
    icon: Send,
    title: "GitHub-native delivery",
    description:
      "Post completed reviews back to GitHub with inline comments where lines exist in the diff.",
  },
];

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
        <p className="text-[13px] text-muted-foreground">Loading OneDev…</p>
      </div>
    );
  }

  if (status === "authenticated") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <Loader2 className="size-5 animate-spin text-primary" />
        <p className="text-[13px] text-muted-foreground">
          Opening your dashboard…
        </p>
      </div>
    );
  }

  const shownError = error ?? callbackError;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Code2 className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight text-foreground">
            OneDev
          </span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          OAuth-only access
        </span>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-16">
        <div>
          <p className="text-[11px] font-medium text-primary">
            Repository intelligence for GitHub
          </p>
          <h1 className="mt-3 max-w-xl text-3xl leading-[1.1] font-semibold tracking-[-0.02em] text-foreground sm:text-4xl">
            Understand your codebase. Review every pull request.
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
            OneDev maps your repository&apos;s architecture, surfaces concrete
            issues, and reviews pull requests with custom instructions — then
            posts findings straight to GitHub.
          </p>

          <ul className="mt-8 space-y-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground">
                    <Icon className="size-3.5" />
                  </span>
                  <div>
                    <p className="text-[13px] font-medium text-foreground">
                      {feature.title}
                    </p>
                    <p className="mt-0.5 max-w-md text-xs leading-relaxed text-muted-foreground">
                      {feature.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mx-auto w-full max-w-sm lg:mx-0 lg:justify-self-end">
          <div className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Sign in to OneDev
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              Use your GitHub or Google account to continue.
            </p>

            {shownError ? (
              <div className="mt-4 flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>Sign in failed: {shownError}</span>
              </div>
            ) : null}

            <div className="mt-6 space-y-2">
              <Button
                type="button"
                size="lg"
                className="h-10 w-full justify-center bg-zinc-100 text-zinc-950 hover:bg-white"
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
                className="h-10 w-full justify-center"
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
            </div>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
              No passwords or email sign-up. Sign in securely with GitHub or
              Google.
            </p>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-5 pb-8 text-[11px] text-muted-foreground sm:px-8">
        OneDev · AI-powered repository analysis and pull request reviews
      </footer>
    </div>
  );
}
