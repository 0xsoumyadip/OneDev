import { z } from "zod";
import { uuidSchema } from "./common";

export const repositoryAnalysisJobSchema = z.object({
  type: z.literal("REPOSITORY_ANALYSIS"),
  repositoryAnalysisId: uuidSchema,
});

export const pullRequestReviewJobSchema = z.object({
  type: z.literal("PULL_REQUEST_REVIEW"),
  pullRequestReviewId: uuidSchema,
});

export const queueJobSchema = z.discriminatedUnion("type", [
  repositoryAnalysisJobSchema,
  pullRequestReviewJobSchema,
]);
