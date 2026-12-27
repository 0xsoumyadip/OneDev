import prisma from "database";
import type { JobPayloads } from "validation";
import { logger } from "../logger";
import {
  createPullRequestReview,
  getInstallationAccessToken,
  getPullRequestDiff,
  listPullRequestReviewComments,
  listPullRequestReviews,
  parseGitHubRepoUrl,
  type GitHubPullRequestReviewComment,
} from "../services/github";
import { collectDiffLines } from "../utils/diff";
import { formatFindingComment } from "../utils/findings";
import { truncateText } from "../utils/text";

const MAX_INLINE_COMMENTS = 50;
const MAX_REVIEW_BODY_CHARS = 60_000;
const MAX_COMMENT_BODY_CHARS = 60_000;

interface InlineCandidate {
  finding: {
    id: string;
    severity: string;
    category: string;
    title: string;
    description: string | null;
    suggestion: string | null;
    filePath: string;
    startLine: number | null;
    endLine: number | null;
  };
  path: string;
  line: number;
}

function pickLineInDiff(
  linesByPath: Map<string, Set<number>>,
  finding: { filePath: string; startLine: number | null; endLine: number | null },
): number | null {
  const validLines = linesByPath.get(finding.filePath);

  if (!validLines) {
    return null;
  }

  for (const candidate of [finding.startLine, finding.endLine]) {
    if (
      candidate !== null &&
      candidate >= 1 &&
      validLines.has(candidate)
    ) {
      return candidate;
    }
  }

  return null;
}

function formatBodyFinding(finding: {
  severity: string;
  category: string;
  title: string;
  description: string | null;
  filePath: string;
  startLine: number | null;
  endLine: number | null;
}): string {
  const line = finding.startLine ?? finding.endLine;
  const location = line ? `${finding.filePath}:${line}` : finding.filePath;
  const lines = [
    `- **${finding.severity} · ${finding.category}** — ${finding.title} (\`${location}\`)`,
  ];

  if (finding.description) {
    lines.push(
      `  ${truncateText(finding.description.replace(/\s+/g, " ").trim(), 500)}`,
    );
  }

  return lines.join("\n");
}

function githubReviewEvent(
  recommendation: "APPROVE" | "COMMENT" | "REQUEST_CHANGES" | null,
): "APPROVE" | "COMMENT" | "REQUEST_CHANGES" {
  if (recommendation === "APPROVE") {
    return "APPROVE";
  }

  if (recommendation === "REQUEST_CHANGES") {
    return "REQUEST_CHANGES";
  }

  return "COMMENT";
}

async function syncGithubCommentIds(
  reviewId: string,
  candidates: InlineCandidate[],
  token: string,
  owner: string,
  repo: string,
  prNumber: number,
  githubReviewId: number,
): Promise<void> {
  if (candidates.length === 0) {
    return;
  }

  try {
    const githubComments = await listPullRequestReviewComments(
      token,
      owner,
      repo,
      prNumber,
      githubReviewId,
    );
    const remaining: GitHubPullRequestReviewComment[] = [...githubComments];

    for (const candidate of candidates) {
      const index = remaining.findIndex(
        (comment) =>
          comment.path === candidate.path &&
          (comment.line ?? comment.original_line ?? null) === candidate.line,
      );

      if (index === -1) {
        continue;
      }

      const [comment] = remaining.splice(index, 1);

      if (!comment) {
        continue;
      }

      await prisma.reviewFinding.update({
        where: { id: candidate.finding.id },
        data: { githubCommentId: String(comment.id) },
      });
    }
  } catch (error) {
    logger.warn("Unable to sync GitHub review comment ids", {
      pullRequestReviewId: reviewId,
      githubReviewId,
      error,
    });
  }
}

export async function postGithubReview(
  payload: JobPayloads["post-github-review"],
): Promise<void> {
  const review = await prisma.pullRequestReview.findUnique({
    where: { id: payload.pullRequestReviewId },
    include: {
      findings: {
        orderBy: [{ filePath: "asc" }, { startLine: "asc" }],
      },
      pullRequest: {
        include: {
          repository: {
            include: { githubInstallation: true },
          },
        },
      },
    },
  });

  if (!review) {
    throw new Error(
      `Pull request review ${payload.pullRequestReviewId} not found`,
    );
  }

  if (review.status !== "COMPLETED") {
    throw new Error(
      `Pull request review ${review.id} is ${review.status}; only COMPLETED reviews can be posted`,
    );
  }

  if (review.githubReviewId || review.postedToGithubAt) {
    logger.info("Pull request review already posted to GitHub; skipping", {
      pullRequestReviewId: review.id,
      githubReviewId: review.githubReviewId,
    });
    return;
  }

  const pullRequest = review.pullRequest;
  const repository = pullRequest.repository;
  const { owner, repo } = parseGitHubRepoUrl(repository.url);
  const token = await getInstallationAccessToken(
    repository.githubInstallation.installationId,
  );
  const marker = `<!-- onedev-review:${review.id} -->`;

  const existingReviews = await listPullRequestReviews(
    token,
    owner,
    repo,
    pullRequest.number,
  );
  const existingReview = existingReviews.find(
    (candidate) =>
      typeof candidate.body === "string" && candidate.body.includes(marker),
  );

  if (existingReview) {
    await prisma.pullRequestReview.update({
      where: { id: review.id },
      data: {
        githubReviewId: String(existingReview.id),
        postedToGithubAt: new Date(),
      },
    });

    logger.info("Review was already present on GitHub; recorded existing review", {
      pullRequestReviewId: review.id,
      githubReviewId: existingReview.id,
    });
    return;
  }

  const diff = await getPullRequestDiff(
    token,
    owner,
    repo,
    pullRequest.baseSha,
    pullRequest.headSha,
  );
  const diffLines = collectDiffLines(diff).linesByPath;
  const inlineCandidates: InlineCandidate[] = [];
  const bodyFindings: typeof review.findings = [];

  for (const finding of review.findings) {
    const line = pickLineInDiff(diffLines, finding);

    if (line !== null && inlineCandidates.length < MAX_INLINE_COMMENTS) {
      inlineCandidates.push({
        finding,
        path: finding.filePath,
        line,
      });
    } else {
      bodyFindings.push(finding);
    }
  }

  const summary = review.summary?.trim() || "OneDev pull request review";
  const bodySections = [summary];

  if (bodyFindings.length > 0) {
    bodySections.push(
      [
        "### Additional findings",
        ...bodyFindings.map(formatBodyFinding),
      ].join("\n"),
    );
  }

  const body = `${truncateText(bodySections.join("\n\n"), MAX_REVIEW_BODY_CHARS)}\n\n${marker}`;

  const comments = inlineCandidates.map((candidate) => ({
    path: candidate.path,
    line: candidate.line,
    side: "RIGHT" as const,
    body: truncateText(
      formatFindingComment(candidate.finding),
      MAX_COMMENT_BODY_CHARS,
    ),
  }));

  const created = await createPullRequestReview(
    token,
    owner,
    repo,
    pullRequest.number,
    {
      commit_id: review.headSha,
      body,
      event: githubReviewEvent(review.recommendation),
      ...(comments.length > 0 ? { comments } : {}),
    },
  );

  await prisma.pullRequestReview.update({
    where: { id: review.id },
    data: {
      githubReviewId: String(created.id),
      postedToGithubAt: new Date(),
    },
  });

  await syncGithubCommentIds(
    review.id,
    inlineCandidates,
    token,
    owner,
    repo,
    pullRequest.number,
    created.id,
  );

  logger.info("Pull request review posted to GitHub", {
    pullRequestReviewId: review.id,
    githubReviewId: created.id,
    inlineCommentCount: inlineCandidates.length,
    bodyFindingCount: bodyFindings.length,
  });
}
