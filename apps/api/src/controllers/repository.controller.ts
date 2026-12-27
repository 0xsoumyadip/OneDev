import prisma from "database";
import type { Request, Response, NextFunction } from "express";
import { enqueue } from "queue";
import {
  idParamSchema,
  indexRepositoryBodySchema,
  JOB_NAMES,
} from "validation";

export async function listRepositories(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.user.id;

    const repositories = await prisma.repository.findMany({
      where: {
        userId,
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Fetched repositories successfully",
      repositories,
    });
  } catch (error) {
    console.error("List of repositories error: ", error);
    next(error);
  }
}

export async function getRepository(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);

    const repo = await prisma.repository.findUnique({
      where: {
        id,
        userId: req.user.id,
      },
    });

    if (!repo) {
      return res.status(404).json({
        success: false,
        message: "Repository not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Repository fetched successfully",
      repository: repo,
    });
  } catch (error) {
    console.error("Get repository error: ", error);
    next(error);
  }
}

export async function indexRepository(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);
    const parsed = indexRepositoryBodySchema.parse(req.body ?? {});

    const repo = await prisma.repository.findUnique({
      where: {
        id,
        userId: req.user.id,
      },
      select: {
        id: true,
      },
    });

    if (!repo) {
      return res.status(404).json({
        success: false,
        message: "Repository not found",
      });
    }

    const jobId = await enqueue(
      JOB_NAMES.INDEX_REPOSITORY,
      parsed.commitSha
        ? {
            repositoryId: repo.id,
            commitSha: parsed.commitSha,
          }
        : {
            repositoryId: repo.id,
          },
    );

    return res.status(202).json({
        success: true,
        message: "Repository indexing queued",
        jobId
    })
  } catch (error) {
    console.error("Index repository error: ", error);
    next(error);
  }
}
