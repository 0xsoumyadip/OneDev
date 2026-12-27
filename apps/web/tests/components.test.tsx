import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { ArchitectureView } from "../src/components/architecture-view";
import { FindingsList } from "../src/components/findings-list";
import { MetaGrid } from "../src/components/meta-grid";
import {
  AccountTypeBadge,
  PullRequestStateBadge,
  RecommendationBadge,
  SeverityBadge,
  StatusBadge,
  VisibilityBadge,
} from "../src/components/status-badge";
import type { ReviewFinding } from "../src/lib/types";

const sampleFinding: ReviewFinding = {
  id: "finding-1",
  repoAnalysisId: "analysis-1",
  pullRequestReviewId: null,
  severity: "HIGH",
  category: "Security",
  title: "SQL injection in user lookup",
  description: "The query interpolates user input directly.",
  suggestion: "Use parameterized queries instead of string concatenation.",
  filePath: "src/db/users.ts",
  startLine: 42,
  endLine: 44,
  codeSnippet: 'db.query(`SELECT * FROM users WHERE id = ${id}`)',
  githubCommentId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("status badges", () => {
  test("render human-readable labels", () => {
    expect(renderToStaticMarkup(<StatusBadge status="QUEUED" />)).toContain(
      "Queued",
    );
    expect(renderToStaticMarkup(<StatusBadge status="COMPLETED" />)).toContain(
      "Completed",
    );
    expect(renderToStaticMarkup(<SeverityBadge severity="CRITICAL" />)).toContain(
      "Critical",
    );
    expect(
      renderToStaticMarkup(
        <RecommendationBadge recommendation="REQUEST_CHANGES" />,
      ),
    ).toContain("Request changes");
    expect(
      renderToStaticMarkup(<RecommendationBadge recommendation={null} />),
    ).toContain("No recommendation");
    expect(
      renderToStaticMarkup(<VisibilityBadge visibility="PRIVATE" />),
    ).toContain("Private");
    expect(
      renderToStaticMarkup(<VisibilityBadge visibility="PUBLIC" />),
    ).toContain("Public");
    expect(
      renderToStaticMarkup(<PullRequestStateBadge state="MERGED" />),
    ).toContain("Merged");
    expect(
      renderToStaticMarkup(<AccountTypeBadge accountType="ORGANIZATION" />),
    ).toContain("Organization");
  });
});

describe("FindingsList", () => {
  test("renders finding details, location, suggestion, and severity count", () => {
    const html = renderToStaticMarkup(
      <FindingsList findings={[sampleFinding]} />,
    );

    expect(html).toContain("SQL injection in user lookup");
    expect(html).toContain("src/db/users.ts:42-44");
    expect(html).toContain("Security");
    expect(html).toContain("Use parameterized queries");
    expect(html).toContain("High");
    expect(html).toContain("All");
  });

  test("renders an empty state when there are no findings", () => {
    expect(renderToStaticMarkup(<FindingsList findings={[]} />)).toContain(
      "No findings",
    );
  });
});

describe("ArchitectureView", () => {
  test("renders structured sections for architecture data", () => {
    const html = renderToStaticMarkup(
      <ArchitectureView
        data={{
          components: ["api-gateway", "worker"],
          dataFlow: { request: "API queues jobs for the worker" },
        }}
      />,
    );

    expect(html).toContain("Components");
    expect(html).toContain("api-gateway");
    expect(html).toContain("Data Flow");
    expect(html).toContain("API queues jobs for the worker");
  });

  test("renders a placeholder when architecture data is empty", () => {
    expect(renderToStaticMarkup(<ArchitectureView data={null} />)).toContain(
      "No architecture overview",
    );
  });
});

describe("MetaGrid", () => {
  test("renders labels and values", () => {
    const html = renderToStaticMarkup(
      <MetaGrid
        items={[
          { label: "Model", value: "sarvam-105b" },
          { label: "Commit", value: "abcdef1", mono: true },
        ]}
      />,
    );

    expect(html).toContain("Model");
    expect(html).toContain("sarvam-105b");
    expect(html).toContain("Commit");
    expect(html).toContain("abcdef1");
    expect(html).toContain("font-mono");
  });
});
