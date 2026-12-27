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
  const customTask = input.userPrompt?.trim() || null;
  const taskText = customTask ?? DEFAULT_ANALYSIS_TASK;
  const system = customTask
    ? [
        "You are a senior software architect answering a user's request about a repository snapshot.",
        "The user's Task is the primary objective. Answer it directly and completely.",
        "If the Task asks a question or requests a description, explanation, or recommendation, put the full answer in the `summary` field. Markdown formatting is allowed.",
        "Never return placeholder text such as '...' or an empty summary; always provide a complete, specific answer.",
        "Return ONLY one valid JSON object matching the required schema.",
        "Base every claim strictly on the provided repository index. Do not invent files, dependencies, or behavior.",
        "Also fill `score`, `architectureJson`, and `findings` as best-effort companion data when relevant. Use an empty findings array or an empty architecture object when the Task does not call for them.",
        "Keep the final JSON compact and complete: do not repeat the summary in architectureJson, keep architectureJson to a few key fields, and include at most 5 findings unless the Task explicitly asks for a broader audit.",
        "Findings must reference real file paths from the index and be concrete and actionable.",
        "Use 1-based line numbers only when reasonably confident; otherwise set line fields to null.",
        "Severity must be one of CRITICAL, HIGH, MEDIUM, LOW, INFO.",
        "score is a 0-100 repository health score.",
      ].join(" ")
    : [
        "You are a senior software architect performing a repository architecture and code quality analysis.",
        "Never return placeholder text such as '...' or an empty summary.",
        "Return ONLY one valid JSON object matching the required schema.",
        "Base every claim strictly on the provided repository index. Do not invent files, dependencies, or behavior.",
        "Findings must reference real file paths from the index and be concrete and actionable.",
        "Use 1-based line numbers only when reasonably confident; otherwise set line fields to null.",
        "Severity must be one of CRITICAL, HIGH, MEDIUM, LOW, INFO.",
        "score is a 0-100 repository health score.",
        "architectureJson must be a JSON object describing components, modules, data flow, dependencies, entrypoints, and risks.",
        "Keep the final JSON compact and complete: avoid repetition and include only the most important findings.",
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
    customTask
      ? "Analyze this repository snapshot and answer the Task in the required JSON object."
      : "Analyze this repository snapshot and return the required JSON object.",
    "",
    "Task:",
    taskText,
    ...(customTask
      ? [
          "",
          "Answer the Task directly in the `summary` field; use the other JSON fields as supporting detail.",
        ]
      : []),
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
