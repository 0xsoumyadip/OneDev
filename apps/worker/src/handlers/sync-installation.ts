import prisma from "database";
import type { JobPayloads } from "validation";
import { logger } from "../logger";
import {
  getInstallationAccessToken,
  listInstallationRepositories,
} from "../services/github";

export async function syncInstallation(
  payload: JobPayloads["sync-installation"],
): Promise<void> {
  const installation = await prisma.githubInstallation.findUnique({
    where: { id: payload.githubInstallationId },
  });

  if (!installation) {
    throw new Error(
      `GitHub installation ${payload.githubInstallationId} not found`,
    );
  }

  const token = await getInstallationAccessToken(installation.installationId);
  const repositories = await listInstallationRepositories(token);
  const now = new Date();

  for (const repo of repositories) {
    const data = {
      description: repo.description ?? null,
      defaultBranch: repo.default_branch || "main",
      language: repo.language ?? null,
      visibility: repo.private ? ("PRIVATE" as const) : ("PUBLIC" as const),
      url: repo.html_url,
      lastSyncedAt: now,
    };

    await prisma.repository.upsert({
      where: {
        githubInstallationId_name: {
          githubInstallationId: installation.id,
          name: repo.name,
        },
      },
      create: {
        userId: installation.userId,
        githubInstallationId: installation.id,
        name: repo.name,
        ...data,
      },
      update: data,
    });
  }

  await prisma.githubInstallation.update({
    where: { id: installation.id },
    data: { updatedAt: now },
  });

  logger.info("Installation repositories synced", {
    githubInstallationId: installation.id,
    repositoryCount: repositories.length,
  });
}
