import type { RepositoryIndex } from "../services/indexer";
import { truncateText } from "../utils/text";

export const REVIEW_PROMPT_VERSION = "pull-request-review-v1";

export const DEFAULT_REVIEW_TASK = [
  "1. Summarize the change and its quality in summary.",
  "2. Give a score from 0 to 100.",
  "3. Choose recommendation APPROVE, COMMENT, or REQUEST_CHANGES.",
  "4. List concrete findings about the changed code, referencing file paths and new-file line numbers where possible.",
].join("\n");

export interface ReviewPromptPullRequest {
  number: number;
  title: string;
  description: string | null;
  sourceBranch: string;
  baseSha: string;
  headSha: string;
  state: string;
  url: string;
}

export interface ReviewPromptRepository {
  name: string;
  url: string;
  defaultBranch: string;
  language: string | null;
}

export interface ReviewPromptAnalysis {
  summary: string | null;
  score: number | null;
  architectureJson: unknown;
}

export interface ReviewPromptInput {
  pullRequest: ReviewPromptPullRequest;
  repository: ReviewPromptRepository;
  diff: string;
  index: RepositoryIndex | null;
  analysis: ReviewPromptAnalysis | null;
  maxInputChars: number;
  maxDiffChars: number;
  userPrompt?: string | null;
}

export function buildReviewPrompt(input: ReviewPromptInput): {
  system: string;
  prompt: string;
} {
  const {
    pullRequest,
    repository,
    diff,
    index,
    analysis,
    maxInputChars,
    maxDiffChars,
  } = input;
  const taskText = input.userPrompt?.trim() || DEFAULT_REVIEW_TASK;

  const system = [
    "You are a senior software engineer reviewing a pull request.",
    "Return ONLY one valid JSON object matching the required schema.",
    "Review the provided diff against the repository context. Do not invent files or issues.",
    "Focus findings on bugs, security problems, performance, correctness, and maintainability in the changed code.",
    "Findings must reference file paths from the diff or repository context and 1-based line numbers in the new file version when available; otherwise set line fields to null.",
    "Severity must be one of CRITICAL, HIGH, MEDIUM, LOW, INFO.",
    "recommendation must be APPROVE, COMMENT, or REQUEST_CHANGES.",
    "score is a 0-100 quality score for the pull request.",
  ].join(" ");

  const architectureContext = analysis
    ? truncateText(
        [
          analysis.summary ? `Summary: ${analysis.summary}` : "",
          analysis.score !== null ? `Repository score: ${analysis.score}` : "",
          analysis.architectureJson !== null &&
          analysis.architectureJson !== undefined
            ? `Architecture: ${JSON.stringify(analysis.architectureJson)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
        12_000,
      )
    : "(no previous repository analysis available)";

  const contextBudget = Math.max(
    2000,
    maxInputChars - 3500 - taskText.length,
  );
  const diffText = truncateText(diff, Math.min(maxDiffChars, contextBudget));
  const remaining = Math.max(0, contextBudget - diffText.length);
  const analysisBudget = Math.min(12_000, Math.floor(remaining * 0.2));
  const treeBudget = Math.floor(remaining * 0.3);
  const manifestBudget = Math.floor(remaining * 0.3);
  const excerptBudget = Math.max(
    0,
    remaining - analysisBudget - treeBudget - manifestBudget,
  );

  const analysisText = truncateText(architectureContext, analysisBudget);

  const treeText = index
    ? truncateText(index.files.join("\n"), treeBudget)
    : "(no repository index available)";

  const manifestText = index
    ? truncateText(
        index.manifests
          .map(
            (manifest) => `--- ${manifest.path} ---\n${manifest.content}`,
          )
          .join("\n\n"),
        manifestBudget,
      )
    : "";

  const excerptText = index
    ? truncateText(
        index.excerpts
          .map(
            (excerpt) =>
              `--- ${excerpt.path} (${excerpt.language}) ---\n${excerpt.content}`,
          )
          .join("\n\n"),
        excerptBudget,
      )
    : "";

  const prompt = [
    "Review this pull request and return the required JSON object.",
    "",
    "Task:",
    taskText,
    "",
    "Pull request:",
    `- Repository: ${repository.name} (${repository.url})`,
    `- Default branch: ${repository.defaultBranch}`,
    `- Primary language: ${repository.language ?? "unknown"}`,
    `- PR #${pullRequest.number}: ${pullRequest.title}`,
    `- State: ${pullRequest.state}`,
    `- Source branch: ${pullRequest.sourceBranch}`,
    `- Base SHA: ${pullRequest.baseSha}`,
    `- Head SHA: ${pullRequest.headSha}`,
    `- URL: ${pullRequest.url}`,
    `- Description: ${pullRequest.description ?? "(none)"}`,
    "",
    "Previous repository architecture analysis:",
    analysisText || "(none)",
    "",
    "Repository file tree:",
    treeText || "(none)",
    "",
    "Manifests and configuration files:",
    manifestText || "(none)",
    "",
    "Selected source excerpts:",
    excerptText || "(none)",
    "",
    "Pull request diff:",
    diffText || "(diff is empty)",
  ].join("\n");

  return {
    system,
    prompt: truncateText(prompt, maxInputChars),
  };
}
