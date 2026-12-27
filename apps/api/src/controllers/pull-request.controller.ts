import prisma from "database";
import type { NextFunction, Request, Response } from "express";
import { enqueue } from "queue";
import {
  createPullRequestReviewBodySchema,
  idParamSchema,
  JOB_NAMES,
} from "validation";
import { serializePullRequest } from "../utils/serializers";

export async function listRepositoryPullRequests(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);

    const repository = await prisma.repository.findUnique({
      where: {
        id,
        userId: req.user.id,
      },
      select: { id: true },
    });

    if (!repository) {
      return res.status(404).json({
        success: false,
        message: "Repository not found",
      });
    }

    const pullRequests = await prisma.pullRequest.findMany({
      where: { repoId: repository.id },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: {
          select: { reviews: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      pullRequests: pullRequests.map(serializePullRequest),
    });
  } catch (error) {
    console.error("List repository pull requests error: ", error);
    next(error);
  }
}

export async function getPullRequest(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);

    const pullRequest = await prisma.pullRequest.findFirst({
      where: {
        id,
        repository: {
          userId: req.user.id,
        },
      },
      include: {
        repository: {
          select: {
            id: true,
            name: true,
            url: true,
            defaultBranch: true,
          },
        },
        reviews: {
          orderBy: { createdAt: "desc" },
          include: {
            _count: {
              select: { findings: true },
            },
          },
        },
        _count: {
          select: { reviews: true },
        },
      },
    });

    if (!pullRequest) {
      return res.status(404).json({
        success: false,
        message: "Pull request not found",
      });
    }

    return res.status(200).json({
      success: true,
      pullRequest: serializePullRequest(pullRequest),
    });
  } catch (error) {
    console.error("Get pull request error: ", error);
    next(error);
  }
}

export async function listPullRequestReviews(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);

    const pullRequest = await prisma.pullRequest.findFirst({
      where: {
        id,
        repository: {
          userId: req.user.id,
        },
      },
      select: { id: true },
    });

    if (!pullRequest) {
      return res.status(404).json({
        success: false,
        message: "Pull request not found",
      });
    }

    const reviews = await prisma.pullRequestReview.findMany({
      where: { pullRequestId: pullRequest.id },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { findings: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      reviews,
    });
  } catch (error) {
    console.error("List pull request reviews error: ", error);
    next(error);
  }
}

export async function createPullRequestReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);
    const parsed = createPullRequestReviewBodySchema.parse(req.body ?? {});

    const pullRequest = await prisma.pullRequest.findFirst({
      where: {
        id,
        repository: {
          userId: req.user.id,
        },
      },
      select: {
        id: true,
        headSha: true,
      },
    });

    if (!pullRequest) {
      return res.status(404).json({
        success: false,
        message: "Pull request not found",
      });
    }

    const headSha = parsed.headSha ?? pullRequest.headSha;

    const existing = await prisma.pullRequestReview.findUnique({
      where: {
        pullRequestId_headSha: {
          pullRequestId: pullRequest.id,
          headSha,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Review already exists for this commit",
        reviewId: existing.id,
        status: existing.status,
      });
    }

    const review = await prisma.pullRequestReview.create({
      data: {
        pullRequestId: pullRequest.id,
        headSha,
        prompt: parsed.prompt ?? null,
        status: "QUEUED",
      },
    });

    let jobId: string;
    try {
      jobId = await enqueue(JOB_NAMES.REVIEW_PULL_REQUEST, {
        pullRequestReviewId: review.id,
      });
    } catch (error) {
      await prisma.pullRequestReview.update({
        where: { id: review.id },
        data: { status: "FAILED" },
      });

      throw error;
    }

    return res.status(202).json({
      success: true,
      message: "Pull request review queued",
      reviewId: review.id,
      status: "QUEUED",
      jobId,
    });
  } catch (error) {
    console.error("Create pull request review error: ", error);
    next(error);
  }
}
