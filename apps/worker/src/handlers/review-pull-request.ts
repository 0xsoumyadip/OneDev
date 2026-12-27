import prisma from "database";
import {
  pullRequestReviewOutputSchema,
  type JobPayloads,
} from "validation";
import { getSarvamConfig } from "../config";
import { logger } from "../logger";
import { buildReviewPrompt } from "../prompts/review-pull-request";
import {
  getInstallationAccessToken,
  getPullRequestDiff,
  parseGitHubRepoUrl,
} from "../services/github";
import {
  ensureRepositoryIndex,
  type RepositoryIndex,
} from "../services/indexer";
import { generateJson } from "../services/llm";
import { toReviewFindingRows } from "../utils/findings";

export async function reviewPullRequest(
  payload: JobPayloads["review-pull-request"],
): Promise<void> {
  const review = await prisma.pullRequestReview.findUnique({
    where: { id: payload.pullRequestReviewId },
    include: {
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

  if (review.status === "COMPLETED") {
    logger.info("Pull request review already completed; skipping", {
      pullRequestReviewId: review.id,
    });
    return;
  }

  if (review.status === "CANCELLED") {
    logger.info("Pull request review was cancelled; skipping", {
      pullRequestReviewId: review.id,
    });
    return;
  }

  const pullRequest = review.pullRequest;
  const repository = pullRequest.repository;

  try {
    await prisma.pullRequestReview.update({
      where: { id: review.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        completedAt: null,
      },
    });

    const token = await getInstallationAccessToken(
      repository.githubInstallation.installationId,
    );
    const { owner, repo } = parseGitHubRepoUrl(repository.url);
    const diff = await getPullRequestDiff(
      token,
      owner,
      repo,
      pullRequest.baseSha,
      pullRequest.headSha,
    );

    const latestAnalysis = await prisma.repositoryAnalysis.findFirst({
      where: {
        repoId: repository.id,
        status: "COMPLETED",
      },
      orderBy: { completedAt: "desc" },
      select: {
        summary: true,
        score: true,
        architectureJson: true,
      },
    });

    let index: RepositoryIndex | null = null;

    try {
      index = await ensureRepositoryIndex({
        repositoryId: repository.id,
        repositoryUrl: repository.url,
        token,
        ref: pullRequest.headSha,
        commitSha: pullRequest.headSha,
      });
    } catch (error) {
      logger.warn(
        "Repository index unavailable for pull request review; continuing with diff and analysis context",
        {
          pullRequestReviewId: review.id,
          repositoryId: repository.id,
          headSha: pullRequest.headSha,
          error,
        },
      );
    }

    const config = getSarvamConfig();
    const prompt = buildReviewPrompt({
      pullRequest: {
        number: pullRequest.number,
        title: pullRequest.title,
        description: pullRequest.description,
        sourceBranch: pullRequest.sourceBranch,
        baseSha: pullRequest.baseSha,
        headSha: pullRequest.headSha,
        state: pullRequest.state,
        url: pullRequest.url,
      },
      repository: {
        name: repository.name,
        url: repository.url,
        defaultBranch: repository.defaultBranch,
        language: repository.language,
      },
      diff,
      index,
      analysis: latestAnalysis,
      maxInputChars: config.maxInputChars,
      maxDiffChars: config.maxDiffChars,
      userPrompt: review.prompt,
    });

    const result = await generateJson({
      system: prompt.system,
      prompt: prompt.prompt,
      schemaName: "pull_request_review",
      schema: pullRequestReviewOutputSchema,
    });

    const findingRows = toReviewFindingRows(
      review.id,
      result.data.findings,
    );

    await prisma.$transaction(async (tx) => {
      await tx.reviewFinding.deleteMany({
        where: { pullRequestReviewId: review.id },
      });

      if (findingRows.length > 0) {
        await tx.reviewFinding.createMany({ data: findingRows });
      }

      await tx.pullRequestReview.update({
        where: { id: review.id },
        data: {
          status: "COMPLETED",
          summary: result.data.summary,
          score: result.data.score,
          recommendation: result.data.recommendation,
          completedAt: new Date(),
        },
      });
    });

    logger.info("Pull request review completed", {
      pullRequestReviewId: review.id,
      pullRequestId: pullRequest.id,
      model: result.model,
      recommendation: result.data.recommendation,
      findingCount: findingRows.length,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      durationMs: result.durationMs,
    });
  } catch (error) {
    try {
      await prisma.pullRequestReview.update({
        where: { id: review.id },
        data: {
          status: "FAILED",
          completedAt: new Date(),
        },
      });
    } catch (updateError) {
      logger.error("Failed to mark pull request review as failed", {
        pullRequestReviewId: review.id,
        error: updateError,
      });
    }

    throw error;
  }
}
