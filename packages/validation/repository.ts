import { z } from "zod";
import {
  branchNameSchema,
  numericIdSchema,
  paginationQuerySchema,
  uuidSchema,
} from "./common";
import { visibilityTypeSchema } from "./enums";

export const repositoryNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9._-]+$/, { error: "Invalid repository name" });

export const createRepositorySchema = z.object({
  installationId: numericIdSchema,
  name: repositoryNameSchema,
  description: z.string().trim().max(1000).nullable().optional(),
  defaultBranch: branchNameSchema.default("main"),
  language: z.string().trim().min(1).max(50).nullable().optional(),
  visibility: visibilityTypeSchema,
  url: z.url().max(2048),
});

export const updateRepositorySchema = z
  .object({
    name: repositoryNameSchema.optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    defaultBranch: branchNameSchema.optional(),
    language: z.string().trim().min(1).max(50).nullable().optional(),
    visibility: visibilityTypeSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: "At least one field must be provided",
  });

export const repositoryParamsSchema = z.object({
  repoId: uuidSchema,
});

export const listRepositoriesQuerySchema = paginationQuerySchema.extend({
  visibility: visibilityTypeSchema.optional(),
  language: z.string().trim().min(1).max(50).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
