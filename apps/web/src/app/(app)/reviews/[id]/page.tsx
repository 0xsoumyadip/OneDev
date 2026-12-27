"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Loader2,
  RefreshCw,
  ScrollText,
  Send,
  ShieldAlert,
} from "lucide-react";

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
import {
  RecommendationBadge,
  StatusBadge,
} from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAsyncResource } from "@/hooks/use-async-resource";
import { usePoll } from "@/hooks/use-poll";
import {
  getErrorMessage,
  getReview,
  postReviewToGithub,
} from "@/lib/api";
import {
  formatDateTime,
  formatScore,
  formatSha,
} from "@/lib/format";
import { useToastStore } from "@/lib/store/toast-store";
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
      label: "Strong",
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

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const pushToast = useToastStore((state) => state.push);

  const {
    data: review,
    loading,
    error,
    reload,
  } = useAsyncResource(() => getReview(id), [id]);

  const [submittingPost, setSubmittingPost] = useState(false);
  const [posting, setPosting] = useState(false);

  const active = review ? isActiveStatus(review.status) : false;
  const postedToGithub = Boolean(
    review?.postedToGithubAt || review?.githubReviewId,
  );

  usePoll(
    () => reload(),
    active || (posting && !postedToGithub),
    2500,
  );

  useEffect(() => {
    if (!posting) return;

    if (postedToGithub) {
      setPosting(false);
      pushToast({
        title: "Review posted to GitHub",
        description: "The worker finished posting this review to the pull request.",
        variant: "success",
      });
      return;
    }

    const timer = window.setTimeout(() => {
      setPosting(false);
      pushToast({
        title: "GitHub posting is still pending",
        description:
          "The worker may still be posting this review. Refresh the page to check again.",
        variant: "default",
      });
    }, 60000);

    return () => window.clearTimeout(timer);
  }, [posting, postedToGithub, pushToast]);

  async function handlePostToGithub() {
    setSubmittingPost(true);
    try {
      await postReviewToGithub(id);
      setPosting(true);
      pushToast({
        title: "Posting queued",
        description: "The worker is posting this review to GitHub.",
        variant: "success",
      });
      void reload();
    } catch (postError) {
      pushToast({
        title: "Unable to post review",
        description: getErrorMessage(postError),
        variant: "error",
      });
    } finally {
      setSubmittingPost(false);
    }
  }

  if (loading && !review) {
    return (
      <div>
        <PageHeader
          title="Pull request review"
          backHref="/repositories"
          backLabel="Repositories"
        />
        <div className="space-y-3">
          <DetailSkeleton />
          <PageLoading label="Loading review…" />
        </div>
      </div>
    );
  }

  if (error && !review) {
    return (
      <div>
        <PageHeader
          title="Pull request review"
          backHref="/repositories"
          backLabel="Repositories"
        />
        <ErrorPanel message={error} onRetry={() => void reload()} />
      </div>
    );
  }

  if (!review) return null;

  const pullRequest = review.pullRequest;
  const repository = pullRequest.repository;
  const findings = review.findings ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Pull request review"
        backHref={`/pull-requests/${pullRequest.id}`}
        backLabel={`PR #${pullRequest.number}`}
        title={`Review · PR #${pullRequest.number}`}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusBadge status={review.status} />
            {review.recommendation ? (
              <RecommendationBadge recommendation={review.recommendation} />
            ) : null}
            <span className="text-muted-foreground/50">·</span>
            <Link
              href={`/pull-requests/${pullRequest.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {pullRequest.title}
            </Link>
            <span className="text-muted-foreground/50">·</span>
            <Link
              href={`/repositories/${repository.id}`}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              {repository.name}
            </Link>
          </span>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a
                href={pullRequest.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink />
                Open PR on GitHub
              </a>
            </Button>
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
          </>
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
            status={review.status}
            startedAt={review.startedAt}
            subject="review"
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
                      label: "Head commit",
                      value: formatSha(review.headSha, 12),
                      mono: true,
                    },
                    {
                      label: "Pull request",
                      value: `#${pullRequest.number}`,
                      mono: true,
                    },
                    {
                      label: "Created",
                      value: formatDateTime(review.createdAt),
                    },
                    {
                      label: "Started",
                      value: formatDateTime(review.startedAt),
                    },
                  ]}
                />
              </CardContent>
            </Card>
            <PromptCard prompt={review.prompt} />
          </div>
        </div>
      ) : null}

      {review.status === "FAILED" ? (
        <ErrorPanel
          title="Review failed"
          message="The worker could not complete this review. Check the worker logs for details, then queue a new review from the pull request page with a different commit or after fixing the issue."
        />
      ) : null}

      {review.status === "CANCELLED" ? (
        <div className="rounded-xl border border-border bg-card/60 p-5 text-sm text-muted-foreground">
          This review was cancelled and did not produce results.
        </div>
      ) : null}

      {review.status === "COMPLETED" ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[240px_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>
                  <Gauge className="size-4 text-primary" />
                  Review score
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {review.score !== null ? (
                  <>
                    <div className="flex items-end gap-1.5">
                      <span
                        className={`text-4xl leading-none font-semibold tracking-tight tabular-nums ${scoreTone(review.score).text}`}
                      >
                        {formatScore(review.score)}
                      </span>
                      <span className="pb-0.5 text-sm text-muted-foreground">
                        / 100
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${scoreTone(review.score).bar}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, review.score))}%`,
                        }}
                      />
                    </div>
                    <p
                      className={`text-xs font-medium ${scoreTone(review.score).text}`}
                    >
                      {scoreTone(review.score).label}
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
                  {review.prompt ? "Prompt response" : "Summary"}
                </CardTitle>
                <CardAction>
                  <RecommendationBadge
                    recommendation={review.recommendation}
                  />
                </CardAction>
                <CardDescription>
                  {review.prompt
                    ? "Direct response to your custom prompt. Score, recommendation, and findings are supporting details."
                    : "Overall assessment of the pull request changes."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
                  {review.summary ||
                    (review.prompt
                      ? "No response was returned."
                      : "No summary was returned.")}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card
            className={
              postedToGithub
                ? "border-emerald-500/25 bg-emerald-500/[0.04]"
                : undefined
            }
          >
            <CardHeader>
              <CardTitle>
                {postedToGithub ? (
                  <CheckCircle2 className="size-4 text-emerald-300" />
                ) : (
                  <Send className="size-4 text-primary" />
                )}
                {postedToGithub ? "Posted to GitHub" : "Post to GitHub"}
              </CardTitle>
              <CardDescription>
                {postedToGithub
                  ? `This review was posted${review.postedToGithubAt ? ` on ${formatDateTime(review.postedToGithubAt)}` : ""}.${
                      review.githubReviewId
                        ? ` GitHub review ID: ${review.githubReviewId}.`
                        : ""
                    }`
                  : "Queue a worker job to post this review to the pull request. Inline comments are created for findings on lines present in the diff; remaining findings are included in the review summary."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              {postedToGithub ? (
                <Button asChild variant="secondary" size="sm">
                  <a
                    href={pullRequest.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink />
                    View review on GitHub
                  </a>
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={submittingPost || posting}
                    onClick={() => void handlePostToGithub()}
                  >
                    {submittingPost || posting ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Send />
                    )}
                    {posting
                      ? "Posting…"
                      : submittingPost
                        ? "Queueing…"
                        : "Post review to GitHub"}
                  </Button>
                  {posting ? (
                    <p className="text-xs text-muted-foreground">
                      The worker is posting this review. This page refreshes
                      automatically.
                    </p>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <PromptCard prompt={review.prompt} />

          <Card>
            <CardHeader>
              <CardTitle>
                <Calendar className="size-4 text-primary" />
                Run details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MetaGrid
                items={[
                  {
                    label: "Head commit",
                    value: formatSha(review.headSha, 12),
                    mono: true,
                  },
                  {
                    label: "Base commit",
                    value: formatSha(pullRequest.baseSha, 12),
                    mono: true,
                  },
                  {
                    label: "Started",
                    value: formatDateTime(review.startedAt),
                  },
                  {
                    label: "Completed",
                    value: formatDateTime(review.completedAt),
                  },
                ]}
              />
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
                  Issues found in this pull request diff, ordered by severity.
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
