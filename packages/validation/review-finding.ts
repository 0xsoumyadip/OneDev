import { z } from "zod";
import { paginationQuerySchema, uuidSchema } from "./common";
import { findingSeveritySchema } from "./enums";

export const createReviewFindingSchema = z
  .object({
    repoAnalysisId: uuidSchema,
    pullRequestReviewId: uuidSchema,
    severity: findingSeveritySchema,
    category: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(300),
    description: z.string().max(10_000).nullable().optional(),
    suggestion: z.string().trim().min(1).max(10_000),
    filePath: z.string().trim().min(1).max(1000),
    startLine: z.number().int().positive().optional(),
    endLine: z.number().int().positive().optional(),
    codeSnippet: z.string().max(20_000).nullable().optional(),
  })
  .refine(
    (data) =>
      data.startLine === undefined ||
      data.endLine === undefined ||
      data.endLine >= data.startLine,
    {
      error: "endLine must be greater than or equal to startLine",
      path: ["endLine"],
    },
  )
  .refine(
    (data) => data.endLine === undefined || data.startLine !== undefined,
    {
      error: "startLine is required when endLine is provided",
      path: ["startLine"],
    },
  );

export const listFindingsQuerySchema = paginationQuerySchema.extend({
  repoAnalysisId: uuidSchema.optional(),
  pullRequestReviewId: uuidSchema.optional(),
  severity: findingSeveritySchema.optional(),
  category: z.string().trim().min(1).max(100).optional(),
  filePath: z.string().trim().min(1).max(1000).optional(),
});

export const reviewFindingParamsSchema = z.object({
  findingId: uuidSchema,
});
