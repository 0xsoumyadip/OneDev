import { z } from "zod";
import { numericIdSchema, uuidSchema } from "./common";
import { githubAccountTypeSchema } from "./enums";

export const githubUsernameSchema = z
  .string()
  .trim()
  .min(1)
  .max(39)
  .regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/, {
    error: "Invalid GitHub username",
  });

export const githubAccountSchema = z.object({
  userId: uuidSchema,
  githubId: numericIdSchema,
  githubUserName: githubUsernameSchema,
  accessToken: z.string().min(1).max(4096),
});

/** Payload accepted by the connect-GitHub endpoint (user comes from session). */
export const connectGithubAccountSchema = githubAccountSchema.omit({
  userId: true,
});

/** @deprecated Use `githubAccountSchema`. Kept for backwards compatibility. */
export const githubAccoountSchema = githubAccountSchema;

export const githubInstallationSchema = z.object({
  userId: uuidSchema,
  installationId: numericIdSchema,
  accountLogin: githubUsernameSchema,
  accountType: githubAccountTypeSchema,
});

/** Payload accepted when linking a GitHub App installation. */
export const connectGithubInstallationSchema = githubInstallationSchema.omit({
  userId: true,
});

/** Query parameters sent by GitHub after an App installation callback. */
export const githubInstallationCallbackQuerySchema = z.object({
  installation_id: numericIdSchema,
  setup_action: z.enum(["install", "update", "request"]),
  state: z.string().min(1).max(512).optional(),
});

export const githubInstallationParamsSchema = z.object({
  installationId: numericIdSchema,
});
