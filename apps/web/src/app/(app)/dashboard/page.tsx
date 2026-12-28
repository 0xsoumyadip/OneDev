"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock3,
  FolderGit2,
  PlugZap,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import { EmptyState, ErrorPanel } from "@/components/feedback";
import { PageHeader } from "@/components/page-header";
import { Stat } from "@/components/stat-card";
import { StatusBadge, VisibilityBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAsyncResource } from "@/hooks/use-async-resource";
import {
  listInstallations,
  listRepositories,
  listRepositoryAnalyses,
} from "@/lib/api";
import { formatRelativeTime, formatScore, formatSha } from "@/lib/format";
import { useAuthStore } from "@/lib/store/auth-store";
import type { Repository, RepositoryAnalysisSummary } from "@/lib/types";

interface ActivityItem {
  analysis: RepositoryAnalysisSummary;
  repository: Repository;
}

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const installations = useAsyncResource(() => listInstallations(), []);
  const repositories = useAsyncResource(() => listRepositories(), []);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);

  const repoList = repositories.data;

  useEffect(() => {
    if (!repoList) return;

    let cancelled = false;
    setActivityLoading(true);
    const recentRepos = repoList.slice(0, 5);

    async function loadActivity() {
      const results = await Promise.all(
        recentRepos.map(async (repository) => {
          try {
            const analyses = await listRepositoryAnalyses(repository.id);
            return analyses.map((analysis) => ({ analysis, repository }));
          } catch {
            return [];
          }
        }),
      );

      if (cancelled) return;

      const merged = results
        .flat()
        .sort(
          (a, b) =>
            new Date(b.analysis.createdAt).getTime() -
            new Date(a.analysis.createdAt).getTime(),
        )
        .slice(0, 6);

      setActivity(merged);
      setActivityLoading(false);
    }

    void loadActivity();
    return () => {
      cancelled = true;
    };
  }, [repoList]);

  const stats = useMemo(() => {
    const repos = repositories.data ?? [];
    return {
      installations: installations.data?.length ?? 0,
      repositories: repos.length,
      privateRepos: repos.filter((repo) => repo.visibility === "PRIVATE").length,
      publicRepos: repos.filter((repo) => repo.visibility === "PUBLIC").length,
    };
  }, [installations.data, repositories.data]);

  const loading = installations.loading || repositories.loading;
  const error = installations.error ?? repositories.error;

  function retryAll() {
    void installations.reload();
    void repositories.reload();
  }

  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";
  const hasOnboardingState =
    !loading &&
    !error &&
    stats.installations === 0 &&
    stats.repositories === 0;

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title={`Welcome back, ${firstName}`}
        description="Track connected installations, repositories, and the latest analysis activity across your workspace."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retryAll}
              disabled={loading}
            >
              <RefreshCw className={loading ? "animate-spin" : undefined} />
              Refresh
            </Button>
            <Button asChild size="sm">
              <Link href="/repositories">
                <FolderGit2 />
                Repositories
              </Link>
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <ErrorPanel message={error} onRetry={retryAll} />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="bg-card p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-6 w-12" />
            </div>
          ))
        ) : (
          <>
            <Stat
              label="Installations"
              value={stats.installations}
              hint="GitHub App connections"
            />
            <Stat
              label="Repositories"
              value={stats.repositories}
              hint="Available for analysis"
            />
            <Stat
              label="Private repos"
              value={stats.privateRepos}
              hint="Visible to your installation"
            />
            <Stat
              label="Public repos"
              value={stats.publicRepos}
              hint="Open source repositories"
            />
          </>
        )}
      </div>

      {hasOnboardingState ? (
        <Card className="mt-4">
          <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50 text-primary">
                <Sparkles className="size-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Connect your first repository
                </h2>
                <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
                  Install the OneDev GitHub App to import repositories. From
                  there you can run architecture analyses, review pull requests,
                  and post findings back to GitHub.
                </p>
              </div>
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link href="/installations">
                <PlugZap />
                Install GitHub App
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>Recent repositories</CardTitle>
                <CardDescription>
                  Most recently updated repositories in your workspace.
                </CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/repositories">
                  View all
                  <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {repositories.loading ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : (repositories.data?.length ?? 0) === 0 ? (
                <EmptyState
                  icon={FolderGit2}
                  title="No repositories synced yet"
                  description="Once an installation is synced, its repositories will show up here."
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
                <div className="divide-y divide-border">
                  {repositories.data!.slice(0, 5).map((repository) => (
                    <Link
                      key={repository.id}
                      href={`/repositories/${repository.id}`}
                      className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0 focus-visible:bg-accent/40"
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
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {repository.description ||
                            `${repository.language ?? "Repository"} · ${repository.defaultBranch}`}
                        </p>
                      </div>
                      <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:block">
                        {formatRelativeTime(repository.updatedAt)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent analyses</CardTitle>
              <CardDescription>
                Latest queued and completed repository analyses.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {repositories.loading || activityLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : activity.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="No analyses yet"
                  description="Open a repository and queue an analysis to see architecture insights and findings here."
                  action={
                    <Button asChild variant="outline" size="sm">
                      <Link href="/repositories">
                        Choose a repository
                        <ArrowRight />
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-border">
                  {activity.map(({ analysis, repository }) => (
                    <Link
                      key={analysis.id}
                      href={`/repositories/${repository.id}?analysis=${analysis.id}`}
                      className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0 focus-visible:bg-accent/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-foreground group-hover:text-primary">
                          {repository.name}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                          <Clock3 className="size-3" />
                          {formatSha(analysis.commitSha)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge status={analysis.status} />
                        {analysis.score !== null ? (
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            Score {formatScore(analysis.score)}
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
