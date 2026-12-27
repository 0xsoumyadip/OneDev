"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock3,
  FolderGit2,
  Globe,
  Lock,
  PlugZap,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import { EmptyState, ErrorPanel } from "@/components/feedback";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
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
import {
  formatRelativeTime,
  formatScore,
  formatSha,
} from "@/lib/format";
import { useAuthStore } from "@/lib/store/auth-store";
import type {
  Repository,
  RepositoryAnalysisSummary,
} from "@/lib/types";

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
        eyebrow="Workspace overview"
        title={`Welcome back, ${firstName}`}
        description="Track connected installations, repositories, and the latest AI analysis activity across your workspace."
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
        <div className="mb-6">
          <ErrorPanel message={error} onRetry={retryAll} />
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="rounded-xl border border-border bg-card/80 p-5"
              >
                <Skeleton className="h-3 w-24" />
                <Skeleton className="mt-3 h-7 w-16" />
              </div>
            ))
          : (
            <>
              <StatCard
                label="Installations"
                value={stats.installations}
                hint="GitHub App connections"
                icon={PlugZap}
                accent="emerald"
              />
              <StatCard
                label="Repositories"
                value={stats.repositories}
                hint="Available for analysis"
                icon={FolderGit2}
                accent="sky"
              />
              <StatCard
                label="Private repos"
                value={stats.privateRepos}
                hint="Visible only to your installation"
                icon={Lock}
                accent="amber"
              />
              <StatCard
                label="Public repos"
                value={stats.publicRepos}
                hint="Open source repositories"
                icon={Globe}
                accent="violet"
              />
            </>
          )}
      </div>

      {hasOnboardingState ? (
        <div className="mt-6">
          <EmptyState
            icon={Sparkles}
            title="Get started with OneDev"
            description="Connect the GitHub App to import repositories. From there you can run architecture analyses, review pull requests, and post findings back to GitHub."
            action={
              <Button asChild size="sm">
                <Link href="/installations">
                  <PlugZap />
                  View installations
                </Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>
                  <FolderGit2 className="size-4 text-primary" />
                  Recent repositories
                </CardTitle>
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
                <div className="divide-y divide-border/70">
                  {repositories.data!.slice(0, 5).map((repository) => (
                    <Link
                      key={repository.id}
                      href={`/repositories/${repository.id}`}
                      className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-black/30 text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">
                        <FolderGit2 className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                            {repository.name}
                          </p>
                          <VisibilityBadge visibility={repository.visibility} />
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {repository.description ||
                            `${repository.language ?? "Repository"} · ${repository.defaultBranch}`}
                        </p>
                      </div>
                      <div className="hidden shrink-0 text-right text-[11px] text-muted-foreground sm:block">
                        <p>Updated {formatRelativeTime(repository.updatedAt)}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <Sparkles className="size-4 text-primary" />
                Recent analyses
              </CardTitle>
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
                <div className="divide-y divide-border/70">
                  {activity.map(({ analysis, repository }) => (
                    <Link
                      key={analysis.id}
                      href={`/repositories/${repository.id}?analysis=${analysis.id}`}
                      className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">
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

      {!loading && !error && !hasOnboardingState ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/installations">
              <PlugZap />
              Manage installations
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/repositories">
              <Plus />
              Run a new analysis
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
