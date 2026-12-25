import { z } from "zod";
import {
  branchNameSchema,
  gitShaSchema,
  paginationQuerySchema,
  uuidSchema,
} from "./common";
import { analysisStatusSchema } from "./enums";

/** Body for `POST /api/repos/analyze`. */
export const createRepositoryAnalysisSchema = z.object({
  repoId: uuidSchema,
  branch: branchNameSchema.optional(),
  commitSha: gitShaSchema.optional(),
});

/** Params for `GET /api/repos/:repoId/analysis/:analysisId`. */
export const repositoryAnalysisParamsSchema = z.object({
  repoId: uuidSchema,
  analysisId: uuidSchema,
});

export const listRepositoryAnalysesQuerySchema = paginationQuerySchema.extend({
  repoId: uuidSchema.optional(),
  status: analysisStatusSchema.optional(),
});
