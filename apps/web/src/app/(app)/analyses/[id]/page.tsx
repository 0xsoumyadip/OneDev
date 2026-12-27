"use client";

import { useParams } from "next/navigation";
import {
  Braces,
  Calendar,
  Gauge,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

import { ArchitectureView } from "@/components/architecture-view";
import {
  DetailSkeleton,
  ErrorPanel,
  PageLoading,
} from "@/components/feedback";
import { FindingsList } from "@/components/findings-list";
import { MetaGrid } from "@/components/meta-grid";
import { PageHeader } from "@/components/page-header";
import { PromptCard } from "@/components/prompt-card";
import { RunProgress } from "@/components/run-progress";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAsyncResource } from "@/hooks/use-async-resource";
import { usePoll } from "@/hooks/use-poll";
import { getAnalysis } from "@/lib/api";
import {
  formatDateTime,
  formatDuration,
  formatNumber,
  formatScore,
  formatSha,
} from "@/lib/format";
import { isActiveStatus } from "@/lib/types";

function scoreTone(score: number): {
  text: string;
  bar: string;
  label: string;
} {
  if (score >= 80) {
    return {
      text: "text-emerald-300",
      bar: "from-emerald-400 to-teal-300",
      label: "Healthy",
    };
  }
  if (score >= 60) {
    return {
      text: "text-amber-300",
      bar: "from-amber-400 to-yellow-300",
      label: "Fair",
    };
  }
  return {
    text: "text-rose-300",
    bar: "from-rose-400 to-orange-300",
    label: "Needs attention",
  };
}

export default function AnalysisDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const {
    data: analysis,
    loading,
    error,
    reload,
  } = useAsyncResource(() => getAnalysis(id), [id]);

  const active = analysis ? isActiveStatus(analysis.status) : false;
  usePoll(() => reload(), active, 2000);

  if (loading && !analysis) {
    return (
      <div>
        <PageHeader
          title="Repository analysis"
          backHref="/repositories"
          backLabel="Repositories"
        />
        <div className="space-y-3">
          <DetailSkeleton />
          <PageLoading label="Loading analysis…" />
        </div>
      </div>
    );
  }

  if (error && !analysis) {
    return (
      <div>
        <PageHeader
          title="Repository analysis"
          backHref="/repositories"
          backLabel="Repositories"
        />
        <ErrorPanel message={error} onRetry={() => void reload()} />
      </div>
    );
  }

  if (!analysis) return null;

  const { repository } = analysis;
  const findings = analysis.findings ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Repository analysis"
        backHref={`/repositories/${repository.id}`}
        backLabel={repository.name}
        title={`Analysis · ${formatSha(analysis.commitSha, 10)}`}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge status={analysis.status} />
            <span className="font-mono text-xs text-muted-foreground">
              {analysis.commitSha}
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span>Created {formatDateTime(analysis.createdAt)}</span>
          </span>
        }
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

      {active ? (
        <div className="space-y-4">
          <RunProgress
            status={analysis.status}
            startedAt={analysis.startedAt}
            subject="analysis"
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>
                  <Calendar className="size-4 text-primary" />
                  Run details
                </CardTitle>
              </CardHeader>
              <CardContent>
                <MetaGrid
                  className="sm:grid-cols-2 lg:grid-cols-2"
                  items={[
                    {
                      label: "Repository",
                      value: repository.name,
                    },
                    {
                      label: "Commit",
                      value: formatSha(analysis.commitSha, 12),
                      mono: true,
                    },
                    {
                      label: "Created",
                      value: formatDateTime(analysis.createdAt),
                    },
                    {
                      label: "Started",
                      value: formatDateTime(analysis.startedAt),
                    },
                  ]}
                />
              </CardContent>
            </Card>
            <PromptCard prompt={analysis.prompt} />
          </div>
        </div>
      ) : null}

      {analysis.status === "FAILED" ? (
        <ErrorPanel
          title="Analysis failed"
          message="The worker could not complete this analysis. Check the worker logs for details, then queue a new analysis from the repository page."
        />
      ) : null}

      {analysis.status === "CANCELLED" ? (
        <div className="rounded-xl border border-border bg-card/60 p-5 text-sm text-muted-foreground">
          This analysis was cancelled and did not produce results.
        </div>
      ) : null}

      {analysis.status === "COMPLETED" ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[240px_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>
                  <Gauge className="size-4 text-primary" />
                  Repository health
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {analysis.score !== null ? (
                  <>
                    <div className="flex items-end gap-1.5">
                      <span
                        className={`text-4xl leading-none font-semibold tracking-tight tabular-nums ${scoreTone(analysis.score).text}`}
                      >
                        {formatScore(analysis.score)}
                      </span>
                      <span className="pb-0.5 text-sm text-muted-foreground">
                        / 100
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${scoreTone(analysis.score).bar}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, analysis.score))}%`,
                        }}
                      />
                    </div>
                    <p
                      className={`text-xs font-medium ${scoreTone(analysis.score).text}`}
                    >
                      {scoreTone(analysis.score).label}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">No score</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <ScrollText className="size-4 text-primary" />
                  {analysis.prompt ? "Prompt response" : "Summary"}
                </CardTitle>
                <CardDescription>
                  {analysis.prompt
                    ? "Direct response to your custom prompt. Score, architecture, and findings below are supporting details."
                    : "High-level architecture and code quality assessment."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
                  {analysis.summary ||
                    (analysis.prompt
                      ? "No response was returned."
                      : "No summary was returned.")}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                <Sparkles className="size-4 text-primary" />
                Run details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MetaGrid
                items={[
                  {
                    label: "Model",
                    value: analysis.model ?? "—",
                    mono: true,
                  },
                  {
                    label: "Prompt version",
                    value: analysis.promptVersion ?? "—",
                    mono: true,
                  },
                  {
                    label: "Duration",
                    value: formatDuration(analysis.durationMs),
                  },
                  {
                    label: "Completed",
                    value: formatDateTime(analysis.completedAt),
                  },
                  {
                    label: "Input tokens",
                    value: formatNumber(analysis.inputTokens),
                  },
                  {
                    label: "Output tokens",
                    value: formatNumber(analysis.outputTokens),
                  },
                  {
                    label: "Commit",
                    value: formatSha(analysis.commitSha, 12),
                    mono: true,
                  },
                  {
                    label: "Findings",
                    value: findings.length,
                  },
                ]}
              />
            </CardContent>
          </Card>

          <PromptCard prompt={analysis.prompt} />

          <Card>
            <CardHeader>
              <CardTitle>
                <Braces className="size-4 text-primary" />
                Architecture overview
              </CardTitle>
              <CardDescription>
                Components, modules, data flow, dependencies, entrypoints, and
                risks extracted from the analyzed snapshot.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ArchitectureView data={analysis.architectureJson} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>
                  <ShieldAlert className="size-4 text-primary" />
                  Findings
                </CardTitle>
                <CardDescription>
                  Concrete issues identified in this snapshot, ordered by
                  severity.
                </CardDescription>
              </div>
              <Badge variant="outline">{findings.length}</Badge>
            </CardHeader>
            <CardContent>
              <FindingsList findings={findings} />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
