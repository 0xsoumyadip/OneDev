export type Visibility = "PUBLIC" | "PRIVATE";

export type AnalysisStatus =
  | "PENDING"
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type ReviewStatus =
  | "PENDING"
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type FindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";

export type ReviewRecommendation = "APPROVE" | "COMMENT" | "REQUEST_CHANGES";

export type PullRequestState = "OPEN" | "CLOSED" | "MERGED";

export type GithubAccountType = "USER" | "ORGANIZATION";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  emailVerified?: boolean;
  username?: string | null;
}

export interface GithubInstallation {
  id: string;
  userId: string;
  installationId: string;
  accountLogin: string;
  accountType: GithubAccountType;
  createdAt: string;
  updatedAt: string;
  _count?: {
    repositories: number;
  };
}

export interface Repository {
  id: string;
  userId: string;
  githubInstallationId: string;
  name: string;
  description: string | null;
  defaultBranch: string;
  language: string | null;
  visibility: Visibility;
  url: string;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewFinding {
  id: string;
  repoAnalysisId: string | null;
  pullRequestReviewId: string | null;
  severity: FindingSeverity;
  category: string;
  title: string;
  description: string | null;
  suggestion: string | null;
  filePath: string;
  startLine: number | null;
  endLine: number | null;
  codeSnippet: string | null;
  githubCommentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RepositoryRef {
  id: string;
  name: string;
  url: string;
  defaultBranch: string;
}

export interface RepositoryAnalysisSummary {
  id: string;
  status: AnalysisStatus;
  commitSha: string;
  prompt: string | null;
  summary: string | null;
  score: number | null;
  model: string | null;
  promptVersion: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    findings: number;
  };
}

export interface RepositoryAnalysisDetail extends RepositoryAnalysisSummary {
  userId: string;
  repoId: string;
  architectureJson: unknown;
  inputTokens: number | null;
  outputTokens: number | null;
  durationMs: number | null;
  findings: ReviewFinding[];
  repository: RepositoryRef;
}

export interface PullRequest {
  id: string;
  repoId: string;
  prId: string;
  number: number;
  title: string;
  description: string | null;
  sourceBranch: string;
  baseSha: string;
  headSha: string;
  state: PullRequestState;
  url: string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    reviews: number;
  };
}

export interface PullRequestReviewSummary {
  id: string;
  pullRequestId: string;
  headSha: string;
  status: ReviewStatus;
  prompt: string | null;
  summary: string | null;
  score: number | null;
  recommendation: ReviewRecommendation | null;
  githubReviewId: string | null;
  postedToGithubAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    findings: number;
  };
}

export interface PullRequestDetail extends PullRequest {
  repository: RepositoryRef;
  reviews: PullRequestReviewSummary[];
}

export interface PullRequestReviewDetail extends PullRequestReviewSummary {
  findings: ReviewFinding[];
  pullRequest: PullRequestDetail & {
    repository: RepositoryRef;
  };
}

export interface CreateAnalysisResponse {
  success: boolean;
  message: string;
  analysisId: string;
  status: AnalysisStatus;
  jobId: string;
}

export interface CreateReviewResponse {
  success: boolean;
  message: string;
  reviewId: string;
  status: ReviewStatus;
  jobId: string;
}

const ACTIVE_STATUSES = new Set([
  "PENDING",
  "QUEUED",
  "RUNNING",
]);

export function isActiveStatus(status: string): boolean {
  return ACTIVE_STATUSES.has(status);
}
