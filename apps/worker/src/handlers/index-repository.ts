import prisma from "database";
import type { JobPayloads } from "validation";
import { logger } from "../logger";
import { getInstallationAccessToken } from "../services/github";
import { ensureRepositoryIndex } from "../services/indexer";

export async function indexRepository(
  payload: JobPayloads["index-repository"],
): Promise<void> {
  const repository = await prisma.repository.findUnique({
    where: { id: payload.repositoryId },
    include: { githubInstallation: true },
  });

  if (!repository) {
    throw new Error(`Repository ${payload.repositoryId} not found`);
  }

  const token = await getInstallationAccessToken(
    repository.githubInstallation.installationId,
  );

  const index = await ensureRepositoryIndex({
    repositoryId: repository.id,
    repositoryUrl: repository.url,
    token,
    ref: repository.defaultBranch,
    commitSha: payload.commitSha,
  });

  logger.info("Repository indexed", {
    repositoryId: repository.id,
    commitSha: index.commitSha,
    fileCount: index.fileCount,
    manifestCount: index.manifests.length,
    excerptCount: index.excerpts.length,
  });
}
