import type { RepositoryIndex } from "../services/indexer";
import { truncateText } from "../utils/text";

export const ANALYSIS_PROMPT_VERSION = "repository-analysis-v1";

export const DEFAULT_ANALYSIS_TASK = [
  "1. Summarize the repository architecture in summary.",
  "2. Give an overall health score from 0 to 100.",
  "3. Fill architectureJson with a structured overview (components, modules, data flow, dependencies, entrypoints, risks).",
  "4. List concrete findings (bugs, security issues, maintainability or architectural risks) with file paths and line ranges where possible.",
].join("\n");

export interface AnalysisPromptRepository {
  name: string;
  url: string;
  defaultBranch: string;
  language: string | null;
}

export interface AnalysisPromptInput {
  repository: AnalysisPromptRepository;
  index: RepositoryIndex;
  maxInputChars: number;
  userPrompt?: string | null;
}

export function buildAnalysisPrompt(input: AnalysisPromptInput): {
  system: string;
  prompt: string;
} {
  const { repository, index, maxInputChars } = input;
  const taskText = input.userPrompt?.trim() || DEFAULT_ANALYSIS_TASK;
  const system = [
    "You are a senior software architect performing a repository architecture and code quality analysis.",
    "Return ONLY one valid JSON object matching the required schema.",
    "Base every claim strictly on the provided repository index. Do not invent files, dependencies, or behavior.",
    "Findings must reference real file paths from the index and be concrete and actionable.",
    "Use 1-based line numbers only when reasonably confident; otherwise set line fields to null.",
    "Severity must be one of CRITICAL, HIGH, MEDIUM, LOW, INFO.",
    "score is a 0-100 repository health score.",
    "architectureJson must be a JSON object describing components, modules, data flow, dependencies, entrypoints, and risks.",
  ].join(" ");

  const languageSummary = Object.entries(index.languages)
    .sort((a, b) => b[1] - a[1])
    .map(([language, count]) => `${language}: ${count}`)
    .join(", ");

  const contextBudget = Math.max(
    2000,
    maxInputChars - 3500 - taskText.length,
  );
  const treeBudget = Math.floor(contextBudget * 0.25);
  const manifestBudget = Math.floor(contextBudget * 0.3);
  const excerptBudget = Math.max(0, contextBudget - treeBudget - manifestBudget);

  const treeText = truncateText(index.files.join("\n"), treeBudget);

  const manifestText = truncateText(
    index.manifests
      .map(
        (manifest) =>
          `--- ${manifest.path} ---\n${manifest.content}`,
      )
      .join("\n\n"),
    manifestBudget,
  );

  const excerptText = truncateText(
    index.excerpts
      .map(
        (excerpt) =>
          `--- ${excerpt.path} (${excerpt.language}) ---\n${excerpt.content}`,
      )
      .join("\n\n"),
    excerptBudget,
  );

  const prompt = [
    "Analyze this repository snapshot and return the required JSON object.",
    "",
    "Task:",
    taskText,
    "",
    "Repository metadata:",
    `- Name: ${repository.name}`,
    `- URL: ${repository.url}`,
    `- Default branch: ${repository.defaultBranch}`,
    `- Primary language: ${repository.language ?? "unknown"}`,
    `- Commit SHA: ${index.commitSha}`,
    `- File count (indexed): ${index.fileCount}`,
    `- Languages: ${languageSummary || "unknown"}`,
    "",
    "Repository file tree:",
    treeText || "(no files found)",
    "",
    "Manifests and configuration files:",
    manifestText || "(no manifests found)",
    "",
    "Selected source excerpts:",
    excerptText || "(no source files found)",
  ].join("\n");

  return {
    system,
    prompt: truncateText(prompt, maxInputChars),
  };
}
