import { describe, expect, it } from "bun:test";
import {
  JOB_NAMES,
  analysisStatusSchema,
  createGithubAccountSchema,
  createGithubInstallationSchema,
  createPullRequestReviewBodySchema,
  createPullRequestReviewSchema,
  createPullRequestSchema,
  createRepositoryAnalysisBodySchema,
  createRepositoryAnalysisSchema,
  createRepositorySchema,
  createReviewFindingSchema,
  createUserSchema,
  findingSeveritySchema,
  githubAccountSchema,
  githubAccountTypeSchema,
  githubInstallCallbackQuerySchema,
  githubInstallationSchema,
  idParamSchema,
  indexRepositoryBodySchema,
  jobPayloadSchemas,
  pullRequestReviewOutputSchema,
  pullRequestReviewSchema,
  pullRequestSchema,
  pullRequestStateSchema,
  repositoryAnalysisOutputSchema,
  repositoryAnalysisSchema,
  repositorySchema,
  reviewFindingSchema,
  reviewRecommendationSchema,
  reviewStatusSchema,
  updateGithubAccountSchema,
  updateGithubInstallationSchema,
  updatePullRequestReviewSchema,
  updatePullRequestSchema,
  updateRepositoryAnalysisSchema,
  updateRepositorySchema,
  updateReviewFindingSchema,
  updateUserSchema,
  userSchema,
  visibilityTypeSchema,
} from "../index";

const UUID = "11111111-1111-4111-8111-111111111111";
const OTHER_UUID = "22222222-2222-4222-8222-222222222222";
const SHA = "abcdef1234567890";
const ISO_DATE = "2026-01-01T00:00:00.000Z";

describe("idParamSchema", () => {
  it("accepts a valid UUID id", () => {
    expect(idParamSchema.parse({ id: UUID })).toEqual({ id: UUID });
  });

  it("rejects missing and malformed ids", () => {
    expect(idParamSchema.safeParse({}).success).toBe(false);
    expect(idParamSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
  });
});

describe("request body schemas", () => {
  it("validates githubInstallCallbackQuerySchema", () => {
    expect(
      githubInstallCallbackQuerySchema.parse({
        installation_id: "123456",
        setup_action: "install",
        state: "signed-state",
      }),
    ).toEqual({
      installation_id: "123456",
      setup_action: "install",
      state: "signed-state",
    });
    expect(
      githubInstallCallbackQuerySchema.parse({
        installation_id: "123456",
        state: "signed-state",
      }),
    ).toEqual({ installation_id: "123456", state: "signed-state" });
    expect(
      githubInstallCallbackQuerySchema.parse({
        installation_id: "123456",
        setup_action: "update",
      }),
    ).toEqual({ installation_id: "123456", setup_action: "update" });
    expect(
      githubInstallCallbackQuerySchema.safeParse({
        installation_id: "abc",
        state: "signed-state",
      }).success,
    ).toBe(false);
    expect(
      githubInstallCallbackQuerySchema.safeParse({
        installation_id: "123456",
        setup_action: "request",
        state: "signed-state",
      }).success,
    ).toBe(false);
    expect(
      githubInstallCallbackQuerySchema.safeParse({
        state: "signed-state",
      }).success,
    ).toBe(false);
  });

  it("validates indexRepositoryBodySchema", () => {
    expect(indexRepositoryBodySchema.parse({})).toEqual({});
    expect(indexRepositoryBodySchema.parse({ commitSha: SHA })).toEqual({
      commitSha: SHA,
    });

    expect(
      indexRepositoryBodySchema.safeParse({ commitSha: "not-a-sha" }).success,
    ).toBe(false);
    expect(
      indexRepositoryBodySchema.safeParse({ unexpected: true }).success,
    ).toBe(false);
  });

  it("validates createRepositoryAnalysisBodySchema", () => {
    expect(createRepositoryAnalysisBodySchema.parse({})).toEqual({});
    expect(createRepositoryAnalysisBodySchema.parse({ commitSha: SHA })).toEqual({
      commitSha: SHA,
    });
    expect(
      createRepositoryAnalysisBodySchema.parse({
        commitSha: SHA,
        prompt: "  Focus on security.  ",
      }),
    ).toEqual({ commitSha: SHA, prompt: "Focus on security." });
    expect(
      createRepositoryAnalysisBodySchema.parse({
        prompt: "  Explain the authentication flow.  ",
      }),
    ).toEqual({ prompt: "Explain the authentication flow." });

    expect(
      createRepositoryAnalysisBodySchema.safeParse({ commitSha: "bad" }).success,
    ).toBe(false);
    expect(
      createRepositoryAnalysisBodySchema.safeParse({
        commitSha: SHA,
        prompt: "   ",
      }).success,
    ).toBe(false);
    expect(
      createRepositoryAnalysisBodySchema.safeParse({
        commitSha: SHA,
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("validates createPullRequestReviewBodySchema", () => {
    expect(createPullRequestReviewBodySchema.parse({})).toEqual({});
    expect(
      createPullRequestReviewBodySchema.parse({ headSha: SHA }),
    ).toEqual({ headSha: SHA });
    expect(
      createPullRequestReviewBodySchema.parse({
        headSha: SHA,
        prompt: "Check input validation.",
      }),
    ).toEqual({ headSha: SHA, prompt: "Check input validation." });

    expect(
      createPullRequestReviewBodySchema.safeParse({ headSha: "bad" }).success,
    ).toBe(false);
    expect(
      createPullRequestReviewBodySchema.safeParse({
        headSha: SHA,
        prompt: "",
      }).success,
    ).toBe(false);
    expect(
      createPullRequestReviewBodySchema.safeParse({ commitSha: SHA }).success,
    ).toBe(false);
  });
});

describe("enum schemas", () => {
  const cases = [
    [visibilityTypeSchema, "PUBLIC", "INTERNAL"],
    [analysisStatusSchema, "QUEUED", "DONE"],
    [reviewStatusSchema, "COMPLETED", "DONE"],
    [findingSeveritySchema, "CRITICAL", "BLOCKER"],
    [githubAccountTypeSchema, "ORGANIZATION", "BOT"],
    [pullRequestStateSchema, "MERGED", "DRAFT"],
    [reviewRecommendationSchema, "REQUEST_CHANGES", "REJECT"],
  ] as const;

  for (const [schema, validValue, invalidValue] of cases) {
    it(`accepts ${validValue} and rejects ${invalidValue}`, () => {
      expect(schema.parse(validValue)).toBe(validValue);
      expect(schema.safeParse(invalidValue).success).toBe(false);
    });
  }
});

describe("user schemas", () => {
  it("parses minimal create input and applies emailVerified default", () => {
    expect(
      createUserSchema.parse({
        id: UUID,
        name: "Alice",
        email: "alice@example.com",
      }),
    ).toEqual({
      id: UUID,
      name: "Alice",
      email: "alice@example.com",
      emailVerified: false,
    });
  });

  it("rejects credential fields and malformed values", () => {
    expect(
      createUserSchema.safeParse({
        id: UUID,
        name: "Alice",
        email: "alice@example.com",
        password: "secret",
      }).success,
    ).toBe(false);
    expect(
      createUserSchema.safeParse({
        id: UUID,
        name: "Alice",
        email: "not-an-email",
      }).success,
    ).toBe(false);
    expect(
      createUserSchema.safeParse({
        id: UUID,
        name: "",
        email: "alice@example.com",
        image: "not-a-url",
      }).success,
    ).toBe(false);
  });

  it("allows partial updates without password fields", () => {
    expect(updateUserSchema.parse({ name: "New Name" })).toEqual({
      name: "New Name",
    });
    expect(
      updateUserSchema.safeParse({ password: "secret" }).success,
    ).toBe(false);
  });

  it("parses a complete user output", () => {
    const parsed = userSchema.parse({
      id: UUID,
      name: "Alice",
      username: "alice",
      email: "alice@example.com",
      emailVerified: true,
      image: null,
      createdAt: ISO_DATE,
      updatedAt: ISO_DATE,
    });

    expect(parsed.createdAt).toBeInstanceOf(Date);
    expect(parsed.username).toBe("alice");
  });
});

describe("GitHub account and installation schemas", () => {
  it("validates GitHub account create, update, and output schemas", () => {
    expect(
      createGithubAccountSchema.parse({
        userId: UUID,
        githubId: "123",
        githubUserName: "octocat",
        accessToken: "token",
      }),
    ).toEqual({
      userId: UUID,
      githubId: "123",
      githubUserName: "octocat",
      accessToken: "token",
    });

    expect(
      createGithubAccountSchema.safeParse({ userId: UUID }).success,
    ).toBe(false);
    expect(
      updateGithubAccountSchema.parse({ githubUserName: "renamed" }),
    ).toEqual({ githubUserName: "renamed" });
    expect(
      githubAccountSchema.parse({
        id: UUID,
        userId: OTHER_UUID,
        githubId: "123",
        githubUserName: "octocat",
        accessToken: "token",
        createdAt: ISO_DATE,
        updatedAt: ISO_DATE,
      }).githubUserName,
    ).toBe("octocat");
  });

  it("validates GitHub installation schemas", () => {
    const input = {
      userId: UUID,
      installationId: "456",
      accountLogin: "acme",
      accountType: "ORGANIZATION" as const,
    };

    expect(createGithubInstallationSchema.parse(input)).toEqual(input);
    expect(
      createGithubInstallationSchema.safeParse({
        ...input,
        accountType: "BOT",
      }).success,
    ).toBe(false);
    expect(
      updateGithubInstallationSchema.parse({ accountLogin: "renamed" }),
    ).toEqual({ accountLogin: "renamed" });
    expect(
      githubInstallationSchema.parse({
        id: UUID,
        userId: OTHER_UUID,
        installationId: "456",
        accountLogin: "acme",
        accountType: "USER",
        createdAt: ISO_DATE,
        updatedAt: ISO_DATE,
      }).accountLogin,
    ).toBe("acme");
  });
});

describe("repository schemas", () => {
  const minimalRepository = {
    userId: UUID,
    githubInstallationId: OTHER_UUID,
    name: "onedev",
    defaultBranch: "main",
    visibility: "PUBLIC" as const,
    url: "https://github.com/acme/onedev",
  };

  it("parses a minimal repository create input", () => {
    expect(createRepositorySchema.parse(minimalRepository)).toEqual(
      minimalRepository,
    );
  });

  it("rejects invalid repository fields", () => {
    expect(
      createRepositorySchema.safeParse({
        ...minimalRepository,
        url: "not-a-url",
      }).success,
    ).toBe(false);
    expect(
      createRepositorySchema.safeParse({
        ...minimalRepository,
        visibility: "INTERNAL",
      }).success,
    ).toBe(false);
    expect(
      createRepositorySchema.safeParse({
        ...minimalRepository,
        name: "x".repeat(101),
      }).success,
    ).toBe(false);
  });

  it("allows partial repository updates", () => {
    expect(updateRepositorySchema.parse({ name: "renamed" })).toEqual({
      name: "renamed",
    });
  });

  it("parses a complete repository output with coerced dates", () => {
    const parsed = repositorySchema.parse({
      id: UUID,
      ...minimalRepository,
      description: null,
      language: "TypeScript",
      lastSyncedAt: null,
      createdAt: ISO_DATE,
      updatedAt: ISO_DATE,
    });

    expect(parsed.createdAt).toBeInstanceOf(Date);
    expect(parsed.defaultBranch).toBe("main");
  });
});

describe("repository analysis schemas", () => {
  it("parses minimal create input and applies defaults", () => {
    expect(
      createRepositoryAnalysisSchema.parse({
        userId: UUID,
        repoId: OTHER_UUID,
        commitSha: SHA,
      }),
    ).toEqual({
      userId: UUID,
      repoId: OTHER_UUID,
      commitSha: SHA,
      status: "PENDING",
    });
  });

  it("rejects invalid analysis values", () => {
    expect(
      createRepositoryAnalysisSchema.safeParse({
        userId: UUID,
        repoId: OTHER_UUID,
        commitSha: "bad",
      }).success,
    ).toBe(false);
    expect(
      createRepositoryAnalysisSchema.safeParse({
        userId: UUID,
        repoId: OTHER_UUID,
        commitSha: SHA,
        status: "DONE",
      }).success,
    ).toBe(false);
    expect(
      createRepositoryAnalysisSchema.safeParse({
        userId: UUID,
        repoId: OTHER_UUID,
        commitSha: SHA,
        score: 101,
      }).success,
    ).toBe(false);
    expect(
      createRepositoryAnalysisSchema.safeParse({
        userId: UUID,
        repoId: OTHER_UUID,
        commitSha: SHA,
        outputTokens: -1,
      }).success,
    ).toBe(false);
  });

  it("supports partial analysis updates", () => {
    expect(
      updateRepositoryAnalysisSchema.parse({ summary: "Updated" }),
    ).toEqual({ summary: "Updated" });
    expect(
      updateRepositoryAnalysisSchema.safeParse({ score: -1 }).success,
    ).toBe(false);
  });

  it("parses a complete analysis output", () => {
    const parsed = repositoryAnalysisSchema.parse({
      id: UUID,
      userId: UUID,
      repoId: OTHER_UUID,
      status: "COMPLETED",
      commitSha: SHA,
      prompt: "Focus on architecture",
      architectureJson: { version: 1 },
      summary: "Summary",
      score: 90,
      model: "model",
      promptVersion: "v1",
      inputTokens: 10,
      outputTokens: 20,
      durationMs: 300,
      startedAt: ISO_DATE,
      completedAt: ISO_DATE,
      createdAt: ISO_DATE,
      updatedAt: ISO_DATE,
    });

    expect(parsed.architectureJson).toEqual({ version: 1 });
    expect(parsed.completedAt).toBeInstanceOf(Date);
  });

  it("rejects placeholder model summaries for analysis and review output", () => {
    expect(
      repositoryAnalysisOutputSchema.safeParse({
        summary: "...",
        score: 0,
        architectureJson: {},
        findings: [],
      }).success,
    ).toBe(false);
    expect(
      pullRequestReviewOutputSchema.safeParse({
        summary: "   ",
        score: 0,
        recommendation: "COMMENT",
        findings: [],
      }).success,
    ).toBe(false);
    expect(
      repositoryAnalysisOutputSchema.safeParse({
        summary: "The repository is small and easy to maintain.",
        score: 80,
        architectureJson: {},
        findings: [],
      }).success,
    ).toBe(true);
  });
});

describe("pull request schemas", () => {
  const minimalPullRequest = {
    repoId: OTHER_UUID,
    prId: "42",
    number: 1,
    title: "Add feature",
    sourceBranch: "feature",
    baseSha: SHA,
    headSha: SHA,
    url: "https://github.com/acme/onedev/pull/1",
  };

  it("parses minimal create input, coerces prId, and defaults state", () => {
    expect(createPullRequestSchema.parse(minimalPullRequest)).toEqual({
      repoId: OTHER_UUID,
      prId: 42n,
      number: 1,
      title: "Add feature",
      sourceBranch: "feature",
      baseSha: SHA,
      headSha: SHA,
      state: "OPEN",
      url: "https://github.com/acme/onedev/pull/1",
    });
  });

  it("rejects invalid pull request fields", () => {
    expect(
      createPullRequestSchema.safeParse({ ...minimalPullRequest, prId: 0 })
        .success,
    ).toBe(false);
    expect(
      createPullRequestSchema.safeParse({ ...minimalPullRequest, prId: "abc" })
        .success,
    ).toBe(false);
    expect(
      createPullRequestSchema.safeParse({ ...minimalPullRequest, number: 1.5 })
        .success,
    ).toBe(false);
    expect(
      createPullRequestSchema.safeParse({ ...minimalPullRequest, baseSha: "x" })
        .success,
    ).toBe(false);
    expect(
      createPullRequestSchema.safeParse({ ...minimalPullRequest, url: "x" })
        .success,
    ).toBe(false);
  });

  it("allows partial updates and parses output", () => {
    expect(updatePullRequestSchema.parse({ title: "Renamed" })).toEqual({
      title: "Renamed",
    });

    const parsed = pullRequestSchema.parse({
      id: UUID,
      ...minimalPullRequest,
      prId: "42",
      description: null,
      state: "MERGED",
      createdAt: ISO_DATE,
      updatedAt: ISO_DATE,
    });

    expect(parsed.prId).toBe(42n);
    expect(parsed.createdAt).toBeInstanceOf(Date);
  });
});

describe("pull request review schemas", () => {
  it("parses minimal create input and defaults status", () => {
    expect(
      createPullRequestReviewSchema.parse({
        pullRequestId: UUID,
        headSha: SHA,
      }),
    ).toEqual({
      pullRequestId: UUID,
      headSha: SHA,
      status: "PENDING",
    });
  });

  it("rejects invalid review values", () => {
    expect(
      createPullRequestReviewSchema.safeParse({
        pullRequestId: UUID,
        headSha: "bad",
      }).success,
    ).toBe(false);
    expect(
      createPullRequestReviewSchema.safeParse({
        pullRequestId: UUID,
        headSha: SHA,
        score: -1,
      }).success,
    ).toBe(false);
    expect(
      createPullRequestReviewSchema.safeParse({
        pullRequestId: UUID,
        headSha: SHA,
        recommendation: "REJECT",
      }).success,
    ).toBe(false);
  });

  it("supports partial updates and parses output", () => {
    expect(
      updatePullRequestReviewSchema.parse({
        recommendation: "APPROVE",
        score: 95,
      }),
    ).toEqual({
      recommendation: "APPROVE",
      score: 95,
    });

    const parsed = pullRequestReviewSchema.parse({
      id: UUID,
      pullRequestId: OTHER_UUID,
      headSha: SHA,
      status: "COMPLETED",
      prompt: "Check validation",
      summary: "Looks good",
      score: 95,
      recommendation: "APPROVE",
      startedAt: ISO_DATE,
      completedAt: ISO_DATE,
      createdAt: ISO_DATE,
      updatedAt: ISO_DATE,
    });

    expect(parsed.startedAt).toBeInstanceOf(Date);
    expect(parsed.recommendation).toBe("APPROVE");
  });
});

describe("review finding schemas", () => {
  const baseFinding = {
    severity: "HIGH",
    category: "security",
    title: "Issue",
    filePath: "src/index.ts",
  };

  it("accepts exactly one owner and valid line ranges", () => {
    expect(
      createReviewFindingSchema.parse({
        ...baseFinding,
        repoAnalysisId: UUID,
        startLine: 1,
        endLine: 1,
      }),
    ).toMatchObject({
      ...baseFinding,
      repoAnalysisId: UUID,
      startLine: 1,
      endLine: 1,
    });

    expect(
      createReviewFindingSchema.parse({
        ...baseFinding,
        pullRequestReviewId: OTHER_UUID,
      }),
    ).toMatchObject({
      ...baseFinding,
      pullRequestReviewId: OTHER_UUID,
    });
  });

  it("rejects findings without exactly one owner", () => {
    const neither = createReviewFindingSchema.safeParse(baseFinding);
    expect(neither.success).toBe(false);
    if (!neither.success) {
      expect(neither.error.issues[0]?.path).toEqual(["repoAnalysisId"]);
    }

    const both = createReviewFindingSchema.safeParse({
      ...baseFinding,
      repoAnalysisId: UUID,
      pullRequestReviewId: OTHER_UUID,
    });
    expect(both.success).toBe(false);
    if (!both.success) {
      expect(both.error.issues[0]?.path).toEqual(["repoAnalysisId"]);
    }
  });

  it("enforces line ordering and field bounds", () => {
    const reversedLines = createReviewFindingSchema.safeParse({
      ...baseFinding,
      repoAnalysisId: UUID,
      startLine: 10,
      endLine: 5,
    });
    expect(reversedLines.success).toBe(false);
    if (!reversedLines.success) {
      expect(reversedLines.error.issues[0]?.path).toEqual(["endLine"]);
    }

    expect(
      createReviewFindingSchema.safeParse({
        ...baseFinding,
        repoAnalysisId: UUID,
        startLine: 0,
      }).success,
    ).toBe(false);
    expect(
      createReviewFindingSchema.safeParse({
        ...baseFinding,
        repoAnalysisId: UUID,
        severity: "BLOCKER",
      }).success,
    ).toBe(false);
    expect(
      createReviewFindingSchema.safeParse({
        ...baseFinding,
        repoAnalysisId: UUID,
        suggestion: "x".repeat(5001),
      }).success,
    ).toBe(false);
    expect(
      createReviewFindingSchema.safeParse({
        ...baseFinding,
        repoAnalysisId: UUID,
        githubCommentId: "x".repeat(101),
      }).success,
    ).toBe(false);
  });

  it("validates partial updates including cross-field line checks", () => {
    expect(updateReviewFindingSchema.parse({ title: "Renamed" })).toEqual({
      title: "Renamed",
    });
    expect(
      updateReviewFindingSchema.safeParse({ startLine: 3, endLine: 2 }).success,
    ).toBe(false);
    expect(
      updateReviewFindingSchema.safeParse({ startLine: 3 }).success,
    ).toBe(true);
  });

  it("validates complete finding output", () => {
    const parsed = reviewFindingSchema.parse({
      id: UUID,
      repoAnalysisId: UUID,
      pullRequestReviewId: null,
      severity: "MEDIUM",
      category: "style",
      title: "Issue",
      description: null,
      suggestion: null,
      filePath: "src/index.ts",
      startLine: 1,
      endLine: 2,
      codeSnippet: null,
      githubCommentId: null,
      createdAt: ISO_DATE,
      updatedAt: ISO_DATE,
    });

    expect(parsed.createdAt).toBeInstanceOf(Date);
    expect(parsed.severity).toBe("MEDIUM");

    expect(
      reviewFindingSchema.safeParse({
        ...parsed,
        pullRequestReviewId: OTHER_UUID,
      }).success,
    ).toBe(false);
  });
});

describe("job schemas", () => {
  it("defines all expected job names", () => {
    expect(JOB_NAMES).toEqual({
      SYNC_INSTALLATION: "sync-installation",
      INDEX_REPOSITORY: "index-repository",
      ANALYZE_REPOSITORY: "analyze-repository",
      REVIEW_PULL_REQUEST: "review-pull-request",
      POST_GITHUB_REVIEW: "post-github-review",
    });
    expect(Object.keys(jobPayloadSchemas).sort()).toEqual(
      Object.values(JOB_NAMES).sort(),
    );
  });

  it("validates valid payloads for every job", () => {
    expect(
      jobPayloadSchemas[JOB_NAMES.SYNC_INSTALLATION].parse({
        githubInstallationId: UUID,
      }),
    ).toEqual({ githubInstallationId: UUID });

    expect(
      jobPayloadSchemas[JOB_NAMES.INDEX_REPOSITORY].parse({
        repositoryId: UUID,
      }),
    ).toEqual({ repositoryId: UUID });
    expect(
      jobPayloadSchemas[JOB_NAMES.INDEX_REPOSITORY].parse({
        repositoryId: UUID,
        commitSha: SHA,
      }),
    ).toEqual({ repositoryId: UUID, commitSha: SHA });

    expect(
      jobPayloadSchemas[JOB_NAMES.ANALYZE_REPOSITORY].parse({
        repositoryAnalysisId: UUID,
      }),
    ).toEqual({ repositoryAnalysisId: UUID });

    expect(
      jobPayloadSchemas[JOB_NAMES.REVIEW_PULL_REQUEST].parse({
        pullRequestReviewId: UUID,
      }),
    ).toEqual({ pullRequestReviewId: UUID });

    expect(
      jobPayloadSchemas[JOB_NAMES.POST_GITHUB_REVIEW].parse({
        pullRequestReviewId: UUID,
      }),
    ).toEqual({ pullRequestReviewId: UUID });
  });

  it("rejects invalid payloads for every job", () => {
    expect(
      jobPayloadSchemas[JOB_NAMES.SYNC_INSTALLATION].safeParse({}).success,
    ).toBe(false);
    expect(
      jobPayloadSchemas[JOB_NAMES.SYNC_INSTALLATION].safeParse({
        githubInstallationId: "bad",
      }).success,
    ).toBe(false);
    expect(
      jobPayloadSchemas[JOB_NAMES.INDEX_REPOSITORY].safeParse({}).success,
    ).toBe(false);
    expect(
      jobPayloadSchemas[JOB_NAMES.INDEX_REPOSITORY].safeParse({
        repositoryId: UUID,
        commitSha: "bad",
      }).success,
    ).toBe(false);
    expect(
      jobPayloadSchemas[JOB_NAMES.ANALYZE_REPOSITORY].safeParse({}).success,
    ).toBe(false);
    expect(
      jobPayloadSchemas[JOB_NAMES.REVIEW_PULL_REQUEST].safeParse({}).success,
    ).toBe(false);
    expect(
      jobPayloadSchemas[JOB_NAMES.POST_GITHUB_REVIEW].safeParse({
        pullRequestReviewId: "bad",
      }).success,
    ).toBe(false);
  });
});
