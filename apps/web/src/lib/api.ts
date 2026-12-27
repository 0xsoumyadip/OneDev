import type {
  CreateAnalysisResponse,
  CreateReviewResponse,
  GithubInstallation,
  PullRequest,
  PullRequestDetail,
  PullRequestReviewDetail,
  PullRequestReviewSummary,
  Repository,
  RepositoryAnalysisDetail,
  RepositoryAnalysisSummary,
} from "./types";

const API_ROOT = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")}/api/v1`
  : "/api/v1";

export class ApiError extends Error {
  status: number;
  body: Record<string, unknown> | null;

  constructor(
    message: string,
    status: number,
    body: Record<string, unknown> | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body } = options;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_ROOT}${path}`, {
    method,
    headers,
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let parsed: unknown = null;

  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorBody =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    const message =
      typeof errorBody?.message === "string"
        ? errorBody.message
        : `Request failed with status ${response.status}`;

    throw new ApiError(message, response.status, errorBody);
  }

  return parsed as T;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return "Something went wrong";
}

export async function listInstallations(): Promise<GithubInstallation[]> {
  const data = await request<{
    success: boolean;
    installations: GithubInstallation[];
  }>("/installations");
  return data.installations;
}

export async function syncInstallation(id: string): Promise<{ jobId: string }> {
  const data = await request<{
    success: boolean;
    message: string;
    jobId: string;
  }>(`/installations/${encodeURIComponent(id)}/sync`, {
    method: "POST",
  });
  return { jobId: data.jobId };
}

export async function startGithubInstallation(): Promise<{ url: string }> {
  const data = await request<{
    success: boolean;
    message: string;
    url: string;
  }>("/installations/github/install", {
    method: "POST",
  });
  return { url: data.url };
}

export async function listRepositories(): Promise<Repository[]> {
  const data = await request<{
    success: boolean;
    repositories: Repository[];
  }>("/repositories");
  return data.repositories;
}

export async function getRepository(id: string): Promise<Repository> {
  const data = await request<{
    success: boolean;
    repository: Repository;
  }>(`/repositories/${encodeURIComponent(id)}`);
  return data.repository;
}

export async function indexRepository(
  id: string,
  commitSha?: string,
): Promise<{ jobId: string }> {
  const data = await request<{
    success: boolean;
    message: string;
    jobId: string;
  }>(`/repositories/${encodeURIComponent(id)}/index`, {
    method: "POST",
    body: commitSha ? { commitSha } : {},
  });
  return { jobId: data.jobId };
}

export async function listRepositoryAnalyses(
  id: string,
): Promise<RepositoryAnalysisSummary[]> {
  const data = await request<{
    success: boolean;
    analyses: RepositoryAnalysisSummary[];
  }>(`/repositories/${encodeURIComponent(id)}/analyses`);
  return data.analyses;
}

export async function createRepositoryAnalysis(
  id: string,
  input: { commitSha?: string; prompt?: string },
): Promise<CreateAnalysisResponse> {
  return request<CreateAnalysisResponse>(
    `/repositories/${encodeURIComponent(id)}/analyses`,
    {
      method: "POST",
      body: input,
    },
  );
}

export async function getAnalysis(
  id: string,
): Promise<RepositoryAnalysisDetail> {
  const data = await request<{
    success: boolean;
    analysis: RepositoryAnalysisDetail;
  }>(`/analyses/${encodeURIComponent(id)}`);
  return data.analysis;
}

export async function listRepositoryPullRequests(
  id: string,
): Promise<PullRequest[]> {
  const data = await request<{
    success: boolean;
    pullRequests: PullRequest[];
  }>(`/repositories/${encodeURIComponent(id)}/pull-requests`);
  return data.pullRequests;
}

export async function getPullRequest(id: string): Promise<PullRequestDetail> {
  const data = await request<{
    success: boolean;
    pullRequest: PullRequestDetail;
  }>(`/pull-requests/${encodeURIComponent(id)}`);
  return data.pullRequest;
}

export async function listPullRequestReviews(
  id: string,
): Promise<PullRequestReviewSummary[]> {
  const data = await request<{
    success: boolean;
    reviews: PullRequestReviewSummary[];
  }>(`/pull-requests/${encodeURIComponent(id)}/reviews`);
  return data.reviews;
}

export async function createPullRequestReview(
  id: string,
  input: { headSha?: string; prompt?: string },
): Promise<CreateReviewResponse> {
  return request<CreateReviewResponse>(
    `/pull-requests/${encodeURIComponent(id)}/reviews`,
    {
      method: "POST",
      body: input,
    },
  );
}

export async function getReview(id: string): Promise<PullRequestReviewDetail> {
  const data = await request<{
    success: boolean;
    review: PullRequestReviewDetail;
  }>(`/reviews/${encodeURIComponent(id)}`);
  return data.review;
}

export async function postReviewToGithub(
  id: string,
): Promise<{ jobId: string }> {
  const data = await request<{
    success: boolean;
    message: string;
    reviewId: string;
    jobId: string;
  }>(`/reviews/${encodeURIComponent(id)}/post-github`, {
    method: "POST",
  });
  return { jobId: data.jobId };
}
