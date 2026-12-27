import prisma from "database";
import type { Prisma } from "database";
import { repositoryAnalysisOutputSchema, type JobPayloads } from "validation";
import { getSarvamConfig } from "../config";
import { logger } from "../logger";
import {
  ANALYSIS_PROMPT_VERSION,
  buildAnalysisPrompt,
} from "../prompts/analyze-repository";
import { getInstallationAccessToken } from "../services/github";
import { ensureRepositoryIndex } from "../services/indexer";
import { generateJson } from "../services/llm";
import { toAnalysisFindingRows } from "../utils/findings";

export async function analyzeRepository(
  payload: JobPayloads["analyze-repository"],
): Promise<void> {
  const analysis = await prisma.repositoryAnalysis.findUnique({
    where: { id: payload.repositoryAnalysisId },
    include: {
      repository: {
        include: { githubInstallation: true },
      },
    },
  });

  if (!analysis) {
    throw new Error(
      `Repository analysis ${payload.repositoryAnalysisId} not found`,
    );
  }

  if (analysis.status === "COMPLETED") {
    logger.info("Repository analysis already completed; skipping", {
      repositoryAnalysisId: analysis.id,
    });
    return;
  }

  if (analysis.status === "CANCELLED") {
    logger.info("Repository analysis was cancelled; skipping", {
      repositoryAnalysisId: analysis.id,
    });
    return;
  }

  try {
    await prisma.repositoryAnalysis.update({
      where: { id: analysis.id },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        completedAt: null,
      },
    });

    const repository = analysis.repository;
    const token = await getInstallationAccessToken(
      repository.githubInstallation.installationId,
    );
    const index = await ensureRepositoryIndex({
      repositoryId: repository.id,
      repositoryUrl: repository.url,
      token,
      ref: analysis.commitSha,
      commitSha: analysis.commitSha,
    });

    const config = getSarvamConfig();
    const prompt = buildAnalysisPrompt({
      repository: {
        name: repository.name,
        url: repository.url,
        defaultBranch: repository.defaultBranch,
        language: repository.language,
      },
      index,
      maxInputChars: config.maxInputChars,
      userPrompt: analysis.prompt,
    });

    const result = await generateJson({
      system: prompt.system,
      prompt: prompt.prompt,
      schemaName: "repository_analysis",
      schema: repositoryAnalysisOutputSchema,
    });

    const findingRows = toAnalysisFindingRows(
      analysis.id,
      result.data.findings,
    );

    await prisma.$transaction(async (tx) => {
      await tx.reviewFinding.deleteMany({
        where: { repoAnalysisId: analysis.id },
      });

      if (findingRows.length > 0) {
        await tx.reviewFinding.createMany({ data: findingRows });
      }

      await tx.repositoryAnalysis.update({
        where: { id: analysis.id },
        data: {
          status: "COMPLETED",
          summary: result.data.summary,
          score: result.data.score,
          architectureJson: result.data
            .architectureJson as Prisma.InputJsonValue,
          model: result.model,
          promptVersion: ANALYSIS_PROMPT_VERSION,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          durationMs: result.durationMs,
          completedAt: new Date(),
        },
      });
    });

    logger.info("Repository analysis completed", {
      repositoryAnalysisId: analysis.id,
      repositoryId: repository.id,
      model: result.model,
      findingCount: findingRows.length,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      durationMs: result.durationMs,
    });
  } catch (error) {
    try {
      await prisma.repositoryAnalysis.update({
        where: { id: analysis.id },
        data: {
          status: "FAILED",
          completedAt: new Date(),
        },
      });
    } catch (updateError) {
      logger.error("Failed to mark repository analysis as failed", {
        repositoryAnalysisId: analysis.id,
        error: updateError,
      });
    }

    throw error;
  }
}
