import type { Prisma } from "database";

export type FindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";

export interface ModelFinding {
  severity: FindingSeverity;
  category: string;
  title: string;
  description: string | null;
  suggestion: string | null;
  filePath: string;
  startLine: number | null;
  endLine: number | null;
  codeSnippet: string | null;
}

function baseFindingData(finding: ModelFinding) {
  return {
    severity: finding.severity,
    category: finding.category,
    title: finding.title,
    description: finding.description,
    suggestion: finding.suggestion,
    filePath: finding.filePath,
    startLine: finding.startLine,
    endLine: finding.endLine,
    codeSnippet: finding.codeSnippet,
  };
}

export function toAnalysisFindingRows(
  repoAnalysisId: string,
  findings: ModelFinding[],
): Prisma.ReviewFindingCreateManyInput[] {
  return findings.map((finding) => ({
    repoAnalysisId,
    ...baseFindingData(finding),
  }));
}

export function toReviewFindingRows(
  pullRequestReviewId: string,
  findings: ModelFinding[],
): Prisma.ReviewFindingCreateManyInput[] {
  return findings.map((finding) => ({
    pullRequestReviewId,
    ...baseFindingData(finding),
  }));
}

export function formatFindingComment(finding: {
  severity: string;
  category: string;
  title: string;
  description: string | null;
  suggestion: string | null;
}): string {
  const parts = [
    `**${finding.severity} · ${finding.category}** — ${finding.title}`,
  ];

  if (finding.description) {
    parts.push(finding.description);
  }

  if (finding.suggestion) {
    parts.push(`**Suggestion:** ${finding.suggestion}`);
  }

  return parts.join("\n\n");
}
