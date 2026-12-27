import { z } from "zod";
export { ZodError } from "zod";

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

const nonEmptyString = z.string().min(1);
const idSchema = nonEmptyString;
const uuidSchema = z.uuid();
const shaSchema = z
  .string()
  .regex(/^[0-9a-f]{7,64}$/i, "Must be a valid commit SHA");
const dateSchema = z.coerce.date();

const optionalNullableString = (max = 5000) =>
  z.string().max(max).nullable().optional();
const optionalNullableDate = dateSchema.nullable().optional();
const optionalNullableInt = (min = 0) =>
  z.number().int().min(min).nullable().optional();
const optionalNullableScore = z.number().min(0).max(100).nullable().optional();
const optionalPromptSchema = z.string().trim().min(1).max(5000);
const summaryMaxLength = 12000;
const summaryStringSchema = z
  .string()
  .min(1)
  .max(summaryMaxLength)
  .refine((value) => /[\p{L}\p{N}]/u.test(value), {
    message: "summary must contain a real answer, not placeholder text",
  });
const optionalNullableSummary = z
  .string()
  .max(summaryMaxLength)
  .nullable()
  .optional();

// ---------------------------------------------------------------------------
// Enums (mirror schema.prisma)
// ---------------------------------------------------------------------------

export const idParamSchema = z.object({
  id: uuidSchema
});
export const githubInstallCallbackQuerySchema = z.object({
  installation_id: z
    .string()
    .regex(/^\d+$/, "Must be a numeric GitHub installation ID"),
  setup_action: z.enum(["install", "update"]).optional(),
  state: z.string().min(1).optional(),
});
export const indexRepositoryBodySchema = z.strictObject({
  commitSha: shaSchema.optional(),
});
export const createRepositoryAnalysisBodySchema = z.strictObject({
  commitSha: shaSchema.optional(),
  prompt: optionalPromptSchema.optional(),
});
export const createPullRequestReviewBodySchema = z.strictObject({
  headSha: shaSchema.optional(),
  prompt: optionalPromptSchema.optional(),
});
export const visibilityTypeSchema = z.enum(["PUBLIC", "PRIVATE"]);
export const analysisStatusSchema = z.enum([
  "PENDING",
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);
export const reviewStatusSchema = z.enum([
  "PENDING",
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);
export const findingSeveritySchema = z.enum([
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
  "INFO",
]);
export const githubAccountTypeSchema = z.enum(["USER", "ORGANIZATION"]);
export const pullRequestStateSchema = z.enum(["OPEN", "CLOSED", "MERGED"]);
export const reviewRecommendationSchema = z.enum([
  "APPROVE",
  "COMMENT",
  "REQUEST_CHANGES",
]);

// ---------------------------------------------------------------------------
// User (OAuth-only: password and other credential fields are rejected)
// ---------------------------------------------------------------------------

const userInput = z.strictObject({
  id: idSchema,
  name: nonEmptyString,
  username: z.string().min(1).max(50).nullable().optional(),
  email: z.email(),
  emailVerified: z.boolean().default(false).optional(),
  image: z.url().nullable().optional(),
});

export const userSchema = z.object({
  id: idSchema,
  name: nonEmptyString,
  username: z.string().min(1).max(50).nullable(),
  email: z.email(),
  emailVerified: z.boolean(),
  image: z.url().nullable(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createUserSchema = userInput;
export const updateUserSchema = userInput
  .omit({ id: true })
  .partial()
  .extend({ emailVerified: z.boolean().optional() });

// ---------------------------------------------------------------------------
// Application models
// ---------------------------------------------------------------------------

// GithubAccount
const githubAccountInput = z.object({
  userId: idSchema,
  githubId: nonEmptyString,
  githubUserName: z.string().min(1).max(100),
  accessToken: nonEmptyString,
});

export const githubAccountSchema = z.object({
  id: uuidSchema,
  userId: idSchema,
  githubId: nonEmptyString,
  githubUserName: z.string().min(1).max(100),
  accessToken: nonEmptyString,
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createGithubAccountSchema = githubAccountInput;
export const updateGithubAccountSchema = githubAccountInput
  .omit({ userId: true })
  .partial();

// GithubInstallation
const githubInstallationInput = z.object({
  userId: idSchema,
  installationId: nonEmptyString,
  accountLogin: nonEmptyString,
  accountType: githubAccountTypeSchema,
});

export const githubInstallationSchema = z.object({
  id: uuidSchema,
  userId: idSchema,
  installationId: nonEmptyString,
  accountLogin: nonEmptyString,
  accountType: githubAccountTypeSchema,
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createGithubInstallationSchema = githubInstallationInput;
export const updateGithubInstallationSchema = githubInstallationInput
  .omit({ userId: true, installationId: true })
  .partial();

// Repository
const repositoryInput = z.object({
  userId: idSchema,
  githubInstallationId: uuidSchema,
  name: z.string().min(1).max(100),
  description: optionalNullableString(500),
  defaultBranch: nonEmptyString,
  language: z.string().max(50).nullable().optional(),
  visibility: visibilityTypeSchema,
  url: z.url(),
  lastSyncedAt: optionalNullableDate,
});

export const repositorySchema = z.object({
  id: uuidSchema,
  userId: idSchema,
  githubInstallationId: uuidSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable(),
  defaultBranch: nonEmptyString,
  language: z.string().max(50).nullable(),
  visibility: visibilityTypeSchema,
  url: z.url(),
  lastSyncedAt: dateSchema.nullable(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createRepositorySchema = repositoryInput;
export const updateRepositorySchema = repositoryInput
  .omit({ userId: true, githubInstallationId: true })
  .partial();

// RepositoryAnalysis
const repositoryAnalysisInput = z.object({
  userId: idSchema,
  repoId: uuidSchema,
  status: analysisStatusSchema.default("PENDING").optional(),
  commitSha: shaSchema,
  prompt: z.string().max(5000).nullable().optional(),
  architectureJson: z.json().nullable().optional(),
  summary: optionalNullableSummary,
  score: optionalNullableScore,
  model: z.string().max(100).nullable().optional(),
  promptVersion: z.string().max(50).nullable().optional(),
  inputTokens: optionalNullableInt(),
  outputTokens: optionalNullableInt(),
  durationMs: optionalNullableInt(),
  startedAt: optionalNullableDate,
  completedAt: optionalNullableDate,
});

export const repositoryAnalysisSchema = z.object({
  id: uuidSchema,
  userId: idSchema,
  repoId: uuidSchema,
  status: analysisStatusSchema,
  commitSha: shaSchema,
  prompt: z.string().max(5000).nullable(),
  architectureJson: z.json().nullable(),
  summary: z.string().max(summaryMaxLength).nullable(),
  score: z.number().min(0).max(100).nullable(),
  model: z.string().max(100).nullable(),
  promptVersion: z.string().max(50).nullable(),
  inputTokens: z.number().int().min(0).nullable(),
  outputTokens: z.number().int().min(0).nullable(),
  durationMs: z.number().int().min(0).nullable(),
  startedAt: dateSchema.nullable(),
  completedAt: dateSchema.nullable(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createRepositoryAnalysisSchema = repositoryAnalysisInput;
export const updateRepositoryAnalysisSchema = repositoryAnalysisInput
  .omit({ userId: true, repoId: true, commitSha: true })
  .partial()
  .extend({ status: analysisStatusSchema.optional() });

// PullRequest
const pullRequestInput = z.object({
  repoId: uuidSchema,
  prId: z.coerce.bigint().positive(),
  number: z.number().int().positive(),
  title: nonEmptyString,
  description: optionalNullableString(),
  sourceBranch: nonEmptyString,
  baseSha: shaSchema,
  headSha: shaSchema,
  state: pullRequestStateSchema.default("OPEN").optional(),
  url: z.url(),
});

export const pullRequestSchema = z.object({
  id: uuidSchema,
  repoId: uuidSchema,
  prId: z.coerce.bigint().positive(),
  number: z.number().int().positive(),
  title: nonEmptyString,
  description: z.string().max(5000).nullable(),
  sourceBranch: nonEmptyString,
  baseSha: shaSchema,
  headSha: shaSchema,
  state: pullRequestStateSchema,
  url: z.url(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createPullRequestSchema = pullRequestInput;
export const updatePullRequestSchema = pullRequestInput
  .omit({ repoId: true, prId: true, number: true })
  .partial()
  .extend({ state: pullRequestStateSchema.optional() });

// PullRequestReview
const pullRequestReviewInput = z.object({
  pullRequestId: uuidSchema,
  headSha: shaSchema,
  status: reviewStatusSchema.default("PENDING").optional(),
  prompt: z.string().max(5000).nullable().optional(),
  summary: optionalNullableSummary,
  score: optionalNullableScore,
  recommendation: reviewRecommendationSchema.nullable().optional(),
  startedAt: optionalNullableDate,
  completedAt: optionalNullableDate,
});

export const pullRequestReviewSchema = z.object({
  id: uuidSchema,
  pullRequestId: uuidSchema,
  headSha: shaSchema,
  status: reviewStatusSchema,
  prompt: z.string().max(5000).nullable(),
  summary: z.string().max(summaryMaxLength).nullable(),
  score: z.number().min(0).max(100).nullable(),
  recommendation: reviewRecommendationSchema.nullable(),
  startedAt: dateSchema.nullable(),
  completedAt: dateSchema.nullable(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});
export const createPullRequestReviewSchema = pullRequestReviewInput;
export const updatePullRequestReviewSchema = pullRequestReviewInput
  .omit({ pullRequestId: true, headSha: true })
  .partial()
  .extend({ status: reviewStatusSchema.optional() });

// ReviewFinding
const reviewFindingInput = z.object({
  repoAnalysisId: uuidSchema.nullable().optional(),
  pullRequestReviewId: uuidSchema.nullable().optional(),
  severity: findingSeveritySchema,
  category: nonEmptyString,
  title: nonEmptyString,
  description: optionalNullableString(),
  suggestion: optionalNullableString(),
  filePath: nonEmptyString,
  startLine: optionalNullableInt(1),
  endLine: optionalNullableInt(1),
  codeSnippet: optionalNullableString(20000),
  githubCommentId: z.string().max(100).nullable().optional(),
});

const validateFindingLines = (finding: {
  startLine?: number | null;
  endLine?: number | null;
}) =>
  finding.startLine == null ||
  finding.endLine == null ||
  finding.endLine >= finding.startLine;

const validateSingleFindingOwner = (finding: {
  repoAnalysisId?: string | null;
  pullRequestReviewId?: string | null;
}) =>
  Number(Boolean(finding.repoAnalysisId)) +
    Number(Boolean(finding.pullRequestReviewId)) ===
  1;

export const reviewFindingSchema = z
  .object({
    id: uuidSchema,
    repoAnalysisId: uuidSchema.nullable(),
    pullRequestReviewId: uuidSchema.nullable(),
    severity: findingSeveritySchema,
    category: nonEmptyString,
    title: nonEmptyString,
    description: z.string().max(5000).nullable(),
    suggestion: z.string().max(5000).nullable(),
    filePath: nonEmptyString,
    startLine: z.number().int().min(1).nullable(),
    endLine: z.number().int().min(1).nullable(),
    codeSnippet: z.string().max(20000).nullable(),
    githubCommentId: z.string().max(100).nullable(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .refine(validateSingleFindingOwner, {
    message: "Exactly one of repoAnalysisId or pullRequestReviewId is required",
    path: ["repoAnalysisId"],
  })
  .refine(validateFindingLines, {
    message: "endLine must be greater than or equal to startLine",
    path: ["endLine"],
  });

export const createReviewFindingSchema = reviewFindingInput
  .refine(validateSingleFindingOwner, {
    message: "Exactly one of repoAnalysisId or pullRequestReviewId is required",
    path: ["repoAnalysisId"],
  })
  .refine(validateFindingLines, {
    message: "endLine must be greater than or equal to startLine",
    path: ["endLine"],
  });

export const updateReviewFindingSchema = reviewFindingInput
  .partial()
  .refine(validateFindingLines, {
    message: "endLine must be greater than or equal to startLine",
    path: ["endLine"],
  });

const modelFindingSchema = z.strictObject({
  severity: findingSeveritySchema,
  category: nonEmptyString.max(100),
  title: nonEmptyString.max(300),
  description: z.string().max(5000).nullable(),
  suggestion: z.string().max(5000).nullable(),
  filePath: nonEmptyString.max(1000),
  startLine: z.number().int().min(1).nullable(),
  endLine: z.number().int().min(1).nullable(),
  codeSnippet: z.string().max(20000).nullable(),
});

const modelFindingValidation = (data: {
  findings: Array<{
    startLine?: number | null;
    endLine?: number | null;
  }>;
}) => data.findings.every(validateFindingLines);

export const repositoryAnalysisOutputSchema = z
  .object({
    summary: summaryStringSchema,
    score: z.number().min(0).max(100),
    architectureJson: z.record(z.string(), z.json()),
    findings: z.array(modelFindingSchema).max(100),
  })
  .refine(modelFindingValidation, {
    message: "endLine must be greater than or equal to startLine",
    path: ["findings"],
  });

export const pullRequestReviewOutputSchema = z
  .object({
    summary: summaryStringSchema,
    score: z.number().min(0).max(100),
    recommendation: reviewRecommendationSchema,
    findings: z.array(modelFindingSchema).max(100),
  })
  .refine(modelFindingValidation, {
    message: "endLine must be greater than or equal to startLine",
    path: ["findings"],
  });

export const JOB_NAMES = {
  SYNC_INSTALLATION: "sync-installation",
  INDEX_REPOSITORY: "index-repository",
  ANALYZE_REPOSITORY: "analyze-repository",
  REVIEW_PULL_REQUEST: "review-pull-request",
  POST_GITHUB_REVIEW: "post-github-review",
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

export const jobPayloadSchemas = {
  [JOB_NAMES.SYNC_INSTALLATION]: z.object({
    githubInstallationId: uuidSchema,
  }),

  [JOB_NAMES.INDEX_REPOSITORY]: z.object({
    repositoryId: uuidSchema,
    commitSha: shaSchema.optional(),
  }),

  [JOB_NAMES.ANALYZE_REPOSITORY]: z.object({
    repositoryAnalysisId: uuidSchema,
  }),

  [JOB_NAMES.REVIEW_PULL_REQUEST]: z.object({
    pullRequestReviewId: uuidSchema,
  }),

  [JOB_NAMES.POST_GITHUB_REVIEW]: z.object({
    pullRequestReviewId: uuidSchema,
  }),
} satisfies Record<JobName, z.ZodType>;

export type JobPayloads = {
  [K in JobName]: z.infer<(typeof jobPayloadSchemas)[K]>;
};
