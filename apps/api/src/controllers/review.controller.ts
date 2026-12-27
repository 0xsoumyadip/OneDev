import prisma from "database";
import type { NextFunction, Request, Response } from "express";
import { enqueue } from "queue";
import { idParamSchema, JOB_NAMES } from "validation";
import { serializePullRequest } from "../utils/serializers";

export async function getReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);

    const review = await prisma.pullRequestReview.findFirst({
      where: {
        id,
        pullRequest: {
          repository: {
            userId: req.user.id,
          },
        },
      },
      include: {
        findings: {
          orderBy: { createdAt: "asc" },
        },
        pullRequest: {
          include: {
            repository: {
              select: {
                id: true,
                name: true,
                url: true,
                defaultBranch: true,
              },
            },
          },
        },
      },
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    const { pullRequest, ...reviewData } = review;

    return res.status(200).json({
      success: true,
      review: {
        ...reviewData,
        pullRequest: serializePullRequest(pullRequest),
      },
    });
  } catch (error) {
    console.error("Get review error: ", error);
    next(error);
  }
}

export async function postReviewToGithub(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = idParamSchema.parse(req.params);

    const review = await prisma.pullRequestReview.findFirst({
      where: {
        id,
        pullRequest: {
          repository: {
            userId: req.user.id,
          },
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    if (review.status !== "COMPLETED") {
      return res.status(409).json({
        success: false,
        message: "Only completed reviews can be posted to GitHub",
        status: review.status,
      });
    }

    const jobId = await enqueue(JOB_NAMES.POST_GITHUB_REVIEW, {
      pullRequestReviewId: review.id,
    });

    return res.status(202).json({
      success: true,
      message: "Review posting queued",
      reviewId: review.id,
      jobId,
    });
  } catch (error) {
    console.error("Post review to GitHub error: ", error);
    next(error);
  }
}
