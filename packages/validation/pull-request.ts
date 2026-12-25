import { z } from "zod";
import {
  branchNameSchema,
  gitShaSchema,
  numericIdSchema,
  paginationQuerySchema,
  uuidSchema,
} from "./common";
import { pullRequestStateSchema, reviewStatusSchema } from "./enums";

export const createPullRequestSchema = z.object({
  prId: numericIdSchema,
  number: z.number().int().positive(),
  title: z.string().trim().min(1).max(500),
  description: z.string().max(10_000).nullable().optional(),
  sourceBranch: branchNameSchema,
  baseSHA: gitShaSchema,
  headSHA: gitShaSchema,
  state: pullRequestStateSchema.default("OPEN"),
  url: z.url().max(2048),
});

export const pullRequestParamsSchema = z.object({
  repoId: uuidSchema,
  pullRequestId: uuidSchema,
});

export const listPullRequestsQuerySchema = paginationQuerySchema.extend({
  state: pullRequestStateSchema.optional(),
  sourceBranch: branchNameSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

/** Body for starting an AI review of a pull request. */
export const createPullRequestReviewSchema = z.object({
  headSHA: gitShaSchema.optional(),
});

export const pullRequestReviewParamsSchema = z.object({
  repoId: uuidSchema,
  pullRequestId: uuidSchema,
  reviewId: uuidSchema,
});

export const listPullRequestReviewsQuerySchema = paginationQuerySchema.extend({
  pullRequestId: uuidSchema.optional(),
  status: reviewStatusSchema.optional(),
});
