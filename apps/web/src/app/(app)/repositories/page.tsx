"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  FolderGit2,
  GitBranch,
  PlugZap,
  RefreshCw,
  Search,
} from "lucide-react";

import { EmptyState, ErrorPanel, ListSkeleton } from "@/components/feedback";
import { PageHeader } from "@/components/page-header";
import { VisibilityBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsyncResource } from "@/hooks/use-async-resource";
import { listRepositories } from "@/lib/api";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

function languageDotClass(language: string | null): string {
  const key = (language ?? "").toLowerCase();
  switch (key) {
    case "typescript":
      return "bg-sky-400";
    case "javascript":
      return "bg-amber-300";
    case "python":
      return "bg-emerald-400";
    case "go":
      return "bg-cyan-300";
    case "rust":
      return "bg-orange-400";
    case "java":
    case "kotlin":
      return "bg-rose-400";
    case "c":
    case "c++":
    case "c#":
      return "bg-violet-400";
    case "ruby":
      return "bg-red-400";
    case "php":
      return "bg-indigo-400";
    default:
      return "bg-zinc-400";
  }
}

export default function RepositoriesPage() {
  const { data, loading, error, reload } = useAsyncResource(
    () => listRepositories(),
    [],
  );
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const repos = data ?? [];
    const needle = query.trim().toLowerCase();
    if (!needle) return repos;

    return repos.filter((repo) =>
      [repo.name, repo.description ?? "", repo.language ?? "", repo.defaultBranch]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [data, query]);

  const repos = data ?? [];
  const syncedCount = repos.filter((repo) => repo.lastSyncedAt !== null).length;

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Repositories"
        description="Repositories imported from your GitHub App installations. Open one to index it, run architecture analyses with a custom prompt, and review its pull requests."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void reload()}
            disabled={loading}
          >
            <RefreshCw className={loading ? "animate-spin" : undefined} />
            Refresh
          </Button>
        }
      />

      {error ? (
        <div className="mb-4">
          <ErrorPanel message={error} onRetry={() => void reload()} />
        </div>
      ) : null}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No repositories yet"
          description="Repositories are imported when a GitHub App installation is synced. If you have already installed the app, open an installation and queue a sync."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/installations">
                <PlugZap />
                Go to installations
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter by name, language, or branch…"
                className="pl-9"
                aria-label="Filter repositories"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {filtered.length === repos.length
                ? `${repos.length} ${repos.length === 1 ? "repository" : "repositories"} · ${syncedCount} synced`
                : `${filtered.length} of ${repos.length} repositories`}
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-card/30 px-6 py-10 text-center">
              <p className="text-[13px] font-medium text-foreground">
                No repositories match “{query.trim()}”
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-2 text-xs text-primary underline-offset-4 hover:underline"
              >
                Clear filter
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="divide-y divide-border">
                {filtered.map((repository) => (
                  <Link
                    key={repository.id}
                    href={`/repositories/${repository.id}`}
                    className="group flex items-center gap-3 px-4 py-3.5 transition-colors outline-none hover:bg-accent/40 focus-visible:bg-accent/40"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50 text-muted-foreground transition-colors group-hover:text-primary">
                      <FolderGit2 className="size-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[13px] font-medium text-foreground group-hover:text-primary">
                          {repository.name}
                        </p>
                        <VisibilityBadge visibility={repository.visibility} />
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {repository.description ||
                          "No description provided for this repository."}
                      </p>
                      <div className="mt-1 flex items-center gap-3 text-[11px] text-muted-foreground md:hidden">
                        {repository.language ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                languageDotClass(repository.language),
                              )}
                            />
                            {repository.language}
                          </span>
                        ) : null}
                        <span>
                          Updated {formatRelativeTime(repository.updatedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="hidden items-center gap-4 text-[11px] text-muted-foreground md:flex">
                      {repository.language ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              languageDotClass(repository.language),
                            )}
                          />
                          {repository.language}
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1 font-mono">
                        <GitBranch className="size-3" />
                        {repository.defaultBranch}
                      </span>
                      <span className="whitespace-nowrap">
                        Updated {formatRelativeTime(repository.updatedAt)}
                      </span>
                    </div>

                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
