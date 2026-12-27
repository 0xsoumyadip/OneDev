"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  BrainCircuit,
  ChevronRight,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitPullRequest,
  History,
  Loader2,
  RefreshCw,
} from "lucide-react";

import {
  DetailSkeleton,
  EmptyState,
  ErrorPanel,
  ListSkeleton,
  PageLoading,
} from "@/components/feedback";
import { MetaGrid } from "@/components/meta-grid";
import { PageHeader } from "@/components/page-header";
import { RepositoryAnalysisChat } from "@/components/repository-analysis-chat";
import { StatusBadge, VisibilityBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAsyncResource } from "@/hooks/use-async-resource";
import { usePoll } from "@/hooks/use-poll";
import {
  getErrorMessage,
  getRepository,
  indexRepository,
  listRepositoryAnalyses,
  listRepositoryPullRequests,
} from "@/lib/api";
import {
  formatDateTime,
  formatRelativeTime,
  formatScore,
  formatSha,
} from "@/lib/format";
import { useToastStore } from "@/lib/store/toast-store";
import { isActiveStatus } from "@/lib/types";

const SHA_PATTERN = /^[0-9a-f]{7,64}$/i;

export default function RepositoryDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const pushToast = useToastStore((state) => state.push);

  const repo = useAsyncResource(() => getRepository(id), [id]);
  const analyses = useAsyncResource(
    () => listRepositoryAnalyses(id),
    [id],
  );
  const pullRequests = useAsyncResource(
    () => listRepositoryPullRequests(id),
    [id],
  );

  const [indexSha, setIndexSha] = useState("");
  const [indexing, setIndexing] = useState(false);

  const hasActiveAnalysis =
    analyses.data?.some((analysis) => isActiveStatus(analysis.status)) ?? false;

  usePoll(() => analyses.reload(), hasActiveAnalysis, 2500);

  async function handleIndex(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = indexSha.trim();

    if (trimmed && !SHA_PATTERN.test(trimmed)) {
      pushToast({
        title: "Invalid commit SHA",
        description: "Use 7–64 hexadecimal characters, or leave it blank.",
        variant: "error",
      });
      return;
    }

    setIndexing(true);
    try {
      await indexRepository(id, trimmed || undefined);
      pushToast({
        title: "Index job queued",
        description: trimmed
          ? `The worker will index commit ${trimmed.slice(0, 10)}.`
          : "The worker will index the repository default branch.",
        variant: "success",
      });
      setIndexSha("");
    } catch (error) {
      pushToast({
        title: "Unable to queue index",
        description: getErrorMessage(error),
        variant: "error",
      });
    } finally {
      setIndexing(false);
    }
  }

  if (repo.loading && !repo.data) {
    return (
      <div>
        <PageHeader
          title="Repository"
          backHref="/repositories"
          backLabel="All repositories"
        />
        <div className="space-y-3">
          <DetailSkeleton />
          <PageLoading label="Loading repository…" />
        </div>
      </div>
    );
  }

  if (repo.error && !repo.data) {
    return (
      <div>
        <PageHeader
          title="Repository"
          backHref="/repositories"
          backLabel="All repositories"
        />
        <ErrorPanel
          message={repo.error}
          onRetry={() => void repo.reload()}
        />
      </div>
    );
  }

  if (!repo.data) return null;

  const repository = repo.data;
  const analysisList = analyses.data ?? [];
  const prList = pullRequests.data ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Repository"
        backHref="/repositories"
        backLabel="All repositories"
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {repository.name}
            <VisibilityBadge visibility={repository.visibility} />
          </span>
        }
        description={
          repository.description ||
          `On branch ${repository.defaultBranch}. Run an analysis or review a pull request to get started.`
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a
                href={repository.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink />
                Open on GitHub
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void repo.reload();
                void analyses.reload();
                void pullRequests.reload();
              }}
              disabled={repo.loading}
            >
              <RefreshCw className={repo.loading ? "animate-spin" : undefined} />
              Refresh
            </Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent>
          <MetaGrid
            items={[
              {
                label: "Default branch",
                mono: true,
                value: (
                  <span className="inline-flex items-center gap-1.5">
                    <GitBranch className="size-3.5 text-muted-foreground" />
                    {repository.defaultBranch}
                  </span>
                ),
              },
              {
                label: "Language",
                value: repository.language ?? "—",
              },
              {
                label: "Last synced",
                value: formatDateTime(repository.lastSyncedAt),
              },
              {
                label: "Last updated",
                value: formatDateTime(repository.updatedAt),
              },
            ]}
          />
        </CardContent>
      </Card>

      {analyses.error ? (
        <div className="mb-4">
          <ErrorPanel
            message={analyses.error}
            onRetry={() => void analyses.reload()}
          />
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] lg:items-start">
        <Card className="order-2 lg:sticky lg:top-20 lg:order-1">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>
                <History className="size-4 text-primary" />
                Analysis history
              </CardTitle>
              <CardDescription>
                Past analysis runs for this repository, newest first. Select a
                run to open its full report.
              </CardDescription>
            </div>
            {analysisList.length > 0 ? (
              <Badge variant="outline">{analysisList.length}</Badge>
            ) : null}
          </CardHeader>
          <CardContent>
            {analyses.loading && !analyses.data ? (
              <ListSkeleton rows={2} />
            ) : analysisList.length === 0 ? (
              <EmptyState
                icon={BrainCircuit}
                title="No analysis history yet"
                description="Ask a question in the chat to queue your first run. Active and completed runs will appear here."
              />
            ) : (
              <div className="max-h-[540px] divide-y divide-border/70 overflow-y-auto pr-1">
                {analysisList.map((analysis) => (
                  <Link
                    key={analysis.id}
                    href={`/analyses/${analysis.id}`}
                    className="group block py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-200 group-hover:text-primary">
                        {analysis.prompt || "Repository architecture analysis"}
                      </p>
                      <StatusBadge status={analysis.status} />
                    </div>

                    {analysis.summary ? (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                        {analysis.summary}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                        {isActiveStatus(analysis.status)
                          ? "Waiting for the worker to finish this run…"
                          : "No summary was returned."}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                      <span className="font-mono">
                        {formatSha(analysis.commitSha, 10)}
                      </span>
                      <span>Score {formatScore(analysis.score)}</span>
                      <span>{analysis._count?.findings ?? 0} findings</span>
                      <span>{formatRelativeTime(analysis.createdAt)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="order-1 space-y-4 lg:order-2">
          <RepositoryAnalysisChat
            repositoryId={repository.id}
            repositoryName={repository.name}
            defaultBranch={repository.defaultBranch}
            onAnalysisQueued={() => void analyses.reload()}
          />

          <Card>
            <CardHeader>
              <CardTitle>
                <FileCode2 className="size-4 text-primary" />
                Index repository
              </CardTitle>
              <CardDescription>
                Build the repository index used by worker analysis jobs. Leave
                the commit blank to use the default branch.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleIndex} className="space-y-3" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="index-commit-sha">
                    Commit SHA (optional)
                  </Label>
                  <Input
                    id="index-commit-sha"
                    name="indexCommitSha"
                    value={indexSha}
                    onChange={(event) => setIndexSha(event.target.value)}
                    placeholder="Default branch"
                    className="font-mono text-xs"
                    maxLength={64}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                  />
                </div>
                <Button
                  type="submit"
                  variant="secondary"
                  className="w-full"
                  disabled={indexing}
                >
                  {indexing ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <FileCode2 />
                  )}
                  {indexing ? "Queueing…" : "Queue index job"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>
            <GitPullRequest className="size-4 text-primary" />
            Pull requests
          </CardTitle>
          <CardDescription>
            Open a pull request to queue an AI review with findings and a
            recommendation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pullRequests.loading && !pullRequests.data ? (
            <ListSkeleton rows={2} />
          ) : pullRequests.error ? (
            <ErrorPanel
              message={pullRequests.error}
              onRetry={() => void pullRequests.reload()}
            />
          ) : prList.length === 0 ? (
            <EmptyState
              icon={GitPullRequest}
              title="No pull requests"
              description="Pull requests associated with this repository will appear here once they are synced."
            />
          ) : (
            <div className="divide-y divide-border/70">
              {prList.map((pullRequest) => (
                <Link
                  key={pullRequest.id}
                  href={`/pull-requests/${pullRequest.id}`}
                  className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-black/30 text-muted-foreground group-hover:border-primary/25 group-hover:text-primary">
                    <GitPullRequest className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        #{pullRequest.number}
                      </span>
                      <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                        {pullRequest.title}
                      </p>
                      <PullRequestStateInline state={pullRequest.state} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <GitBranch className="size-3" />
                        {pullRequest.sourceBranch} → {repository.defaultBranch}
                      </span>
                      <span>
                        {pullRequest._count?.reviews ?? 0} reviews
                      </span>
                      <span>
                        Updated {formatRelativeTime(pullRequest.updatedAt)}
                      </span>
                    </p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PullRequestStateInline({
  state,
}: {
  state: "OPEN" | "CLOSED" | "MERGED";
}) {
  const styles: Record<string, string> = {
    OPEN: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    CLOSED: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    MERGED: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  };
  const labels: Record<string, string> = {
    OPEN: "Open",
    CLOSED: "Closed",
    MERGED: "Merged",
  };

  return (
    <Badge className={styles[state] ?? styles.OPEN}>
      {labels[state] ?? state}
    </Badge>
  );
}
