import { z } from "zod";

/** UUID used as primary key for database records. */
export const uuidSchema = z.uuid();

/** Common `/:id` route parameter schema. */
export const idParamSchema = z.object({
  id: uuidSchema,
});

/** Shared pagination query parameters. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Numeric identifiers coming from GitHub (or Prisma BigInt fields) as strings. */
export const numericIdSchema = z
  .union([z.string(), z.number().int().nonnegative()])
  .transform((value) => String(value))
  .refine((value) => /^\d+$/.test(value), {
    error: "Expected a numeric ID",
  });

/** Git commit SHA (short or full). */
export const gitShaSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{7,40}$/i, {
    error: "Invalid git commit SHA",
  });

/** Git branch name. */
export const branchNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[^\s~^:?*\[\\]+$/, {
    error: "Invalid branch name",
  });

/** Positive integer route/query parameter. */
export const positiveIntSchema = z.coerce.number().int().positive();
