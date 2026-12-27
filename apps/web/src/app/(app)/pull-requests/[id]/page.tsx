"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ChevronRight,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  ListChecks,
  Loader2,
  RefreshCw,
  ScrollText,
} from "lucide-react";

import {
  DetailSkeleton,
  EmptyState,
  ErrorPanel,
  PageLoading,
} from "@/components/feedback";
import { MetaGrid } from "@/components/meta-grid";
import { PageHeader } from "@/components/page-header";
import {
  PullRequestStateBadge,
  RecommendationBadge,
  StatusBadge,
} from "@/components/status-badge";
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
import { Textarea } from "@/components/ui/textarea";
import { useAsyncResource } from "@/hooks/use-async-resource";
import { usePoll } from "@/hooks/use-poll";
import {
  ApiError,
  createPullRequestReview,
  getErrorMessage,
  getPullRequest,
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
const PROMPT_MAX_LENGTH = 5000;

export default function PullRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const pushToast = useToastStore((state) => state.push);

  const {
    data: pullRequest,
    loading,
    error,
    reload,
  } = useAsyncResource(() => getPullRequest(id), [id]);

  const [headSha, setHeadSha] = useState("");
  const [prompt, setPrompt] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasActiveReview =
    pullRequest?.reviews.some((review) => isActiveStatus(review.status)) ??
    false;
  usePoll(() => reload(), hasActiveReview, 2500);

  async function handleCreateReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sha = headSha.trim();

    if (sha && !SHA_PATTERN.test(sha)) {
      setFormError("Use 7–64 hexadecimal characters, or leave the SHA blank.");
      return;
    }

    const trimmedPrompt = prompt.trim();
    if (trimmedPrompt.length > PROMPT_MAX_LENGTH) {
      setFormError(
        `Prompt must be ${PROMPT_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const result = await createPullRequestReview(id, {
        headSha: sha || undefined,
        prompt: trimmedPrompt || undefined,
      });
      pushToast({
        title: "Review queued",
        description: "Opening the review so you can follow its progress.",
        variant: "success",
      });
      router.push(`/reviews/${result.reviewId}`);
    } catch (reviewError) {
      if (
        reviewError instanceof ApiError &&
        reviewError.status === 409 &&
        typeof reviewError.body?.reviewId === "string"
      ) {
        pushToast({
          title: "Review already exists",
          description: "Opening the existing review for this commit.",
          variant: "default",
        });
        router.push(`/reviews/${reviewError.body.reviewId}`);
      } else {
        pushToast({
          title: "Unable to queue review",
          description: getErrorMessage(reviewError),
          variant: "error",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !pullRequest) {
    return (
      <div>
        <PageHeader
          title="Pull request"
          backHref="/repositories"
          backLabel="Repositories"
        />
        <div className="space-y-3">
          <DetailSkeleton />
          <PageLoading label="Loading pull request…" />
        </div>
      </div>
    );
  }

  if (error && !pullRequest) {
    return (
      <div>
        <PageHeader
          title="Pull request"
          backHref="/repositories"
          backLabel="Repositories"
        />
        <ErrorPanel message={error} onRetry={() => void reload()} />
      </div>
    );
  }

  if (!pullRequest) return null;

  const repository = pullRequest.repository;
  const reviews = pullRequest.reviews ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Pull request"
        backHref={`/repositories/${repository.id}`}
        backLabel={repository.name}
        title={
          <span>
            <span className="text-muted-foreground">
              #{pullRequest.number}
            </span>{" "}
            {pullRequest.title}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <PullRequestStateBadge state={pullRequest.state} />
            <span className="text-muted-foreground/50">·</span>
            <Link
              href={`/repositories/${repository.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {repository.name}
            </Link>
            <span className="text-muted-foreground/50">·</span>
            <span>Updated {formatRelativeTime(pullRequest.updatedAt)}</span>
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
                Open on GitHub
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

      <Card className="mb-4">
        <CardContent>
          <MetaGrid
            items={[
              {
                label: "Source branch",
                mono: true,
                value: (
                  <span className="inline-flex items-center gap-1.5">
                    <GitBranch className="size-3.5 text-muted-foreground" />
                    {pullRequest.sourceBranch}
                  </span>
                ),
              },
              {
                label: "Target branch",
                mono: true,
                value: repository.defaultBranch,
              },
              {
                label: "Head commit",
                mono: true,
                value: formatSha(pullRequest.headSha, 12),
              },
              {
                label: "Base commit",
                mono: true,
                value: formatSha(pullRequest.baseSha, 12),
              },
              {
                label: "Created",
                value: formatDateTime(pullRequest.createdAt),
              },
              {
                label: "Updated",
                value: formatDateTime(pullRequest.updatedAt),
              },
              {
                label: "Reviews",
                value: reviews.length,
              },
            ]}
          />
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>
            <ScrollText className="size-4 text-primary" />
            Description
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
            {pullRequest.description ||
              "No description was provided for this pull request."}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>
                <ListChecks className="size-4 text-primary" />
                Reviews
              </CardTitle>
              <CardDescription>
                AI reviews queued for this pull request, newest first. Active
                reviews refresh automatically.
              </CardDescription>
            </div>
            {reviews.length > 0 ? (
              <Badge variant="outline">{reviews.length}</Badge>
            ) : null}
          </CardHeader>
          <CardContent>
            {reviews.length === 0 ? (
              <EmptyState
                icon={GitPullRequest}
                title="No reviews yet"
                description="Queue a review to analyze this pull request's diff and receive findings with a recommendation."
              />
            ) : (
              <div className="divide-y divide-border/70">
                {reviews.map((review) => (
                  <Link
                    key={review.id}
                    href={`/reviews/${review.id}`}
                    className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={review.status} />
                        {review.recommendation ? (
                          <RecommendationBadge
                            recommendation={review.recommendation}
                          />
                        ) : null}
                        {review.prompt ? (
                          <Badge variant="outline" className="text-[10px]">
                            Custom prompt
                          </Badge>
                        ) : null}
                        {review.postedToGithubAt ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/25 text-emerald-300"
                          >
                            Posted
                          </Badge>
                        ) : null}
                      </div>

                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <GitCommitHorizontal className="size-3" />
                          {formatSha(review.headSha, 10)}
                        </span>
                        <span>Score {formatScore(review.score)}</span>
                        <span>
                          {review._count?.findings ?? 0} findings
                        </span>
                      </p>

                      {review.summary ? (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {review.summary}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          Created {formatRelativeTime(review.createdAt)}
                        </p>
                      )}
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <GitPullRequest className="size-4 text-primary" />
              Queue pull request review
            </CardTitle>
            <CardDescription>
              Review the PR diff with optional custom instructions. The worker
              also uses the latest completed repository analysis when available.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateReview}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="review-head-sha">
                  Head commit SHA (optional)
                </Label>
                <Input
                  id="review-head-sha"
                  name="headSha"
                  value={headSha}
                  onChange={(event) => {
                    setHeadSha(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={`Default: ${formatSha(pullRequest.headSha, 12)}`}
                  className="font-mono text-xs"
                  maxLength={64}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                />
                {formError ? (
                  <p className="text-[11px] text-rose-300">{formError}</p>
                ) : (
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Leave blank to review the current PR head commit.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="review-prompt">Task prompt (optional)</Label>
                <Textarea
                  id="review-prompt"
                  name="prompt"
                  value={prompt}
                  onChange={(event) => {
                    setPrompt(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Prioritize security issues and breaking API changes. Check error handling and retry behavior."
                  maxLength={PROMPT_MAX_LENGTH}
                  className="min-h-28 resize-y text-xs leading-relaxed"
                />
                <div className="flex items-start justify-between gap-3 text-[11px] text-muted-foreground">
                  <p className="leading-relaxed">
                    Leave empty to use OneDev&apos;s default PR review task. Your
                    instructions replace only the task; the diff, repository
                    context, and JSON output rules stay fixed.
                  </p>
                  <span className="shrink-0 tabular-nums text-muted-foreground/70">
                    {prompt.length}/{PROMPT_MAX_LENGTH}
                  </span>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={submitting}
              >
                {submitting ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <GitPullRequest />
                )}
                {submitting ? "Queueing…" : "Queue review"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
