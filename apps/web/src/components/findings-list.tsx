"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Lightbulb, ShieldCheck } from "lucide-react";

import { SeverityBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { formatFileLocation } from "@/lib/format";
import type { FindingSeverity, ReviewFinding } from "@/lib/types";
import { cn } from "@/lib/utils";

const severityOrder: FindingSeverity[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
  "INFO",
];

type Filter = "ALL" | FindingSeverity;

export function FindingsList({ findings }: { findings: ReviewFinding[] }) {
  const [filter, setFilter] = useState<Filter>("ALL");

  const counts = useMemo(() => {
    const result: Record<FindingSeverity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
      INFO: 0,
    };
    for (const finding of findings) {
      result[finding.severity] += 1;
    }
    return result;
  }, [findings]);

  const visibleFindings = useMemo(() => {
    const filtered =
      filter === "ALL"
        ? findings
        : findings.filter((finding) => finding.severity === filter);

    return [...filtered].sort((a, b) => {
      const severityDiff =
        severityOrder.indexOf(a.severity) - severityOrder.indexOf(b.severity);
      if (severityDiff !== 0) return severityDiff;
      return a.filePath.localeCompare(b.filePath);
    });
  }, [filter, findings]);

  if (findings.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card/30 px-6 py-10 text-center">
        <span className="flex size-9 items-center justify-center rounded-full border border-success/20 bg-success/10 text-success">
          <ShieldCheck className="size-4" />
        </span>
        <p className="text-[13px] font-medium text-foreground">No findings</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          OneDev did not report any issues for this snapshot.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="inline-flex flex-wrap items-center gap-0.5 rounded-md border border-border bg-card p-0.5">
        <FilterChip
          active={filter === "ALL"}
          onClick={() => setFilter("ALL")}
          label="All"
          count={findings.length}
        />
        {severityOrder.map((severity) =>
          counts[severity] > 0 ? (
            <FilterChip
              key={severity}
              active={filter === severity}
              onClick={() => setFilter(severity)}
              label={severity.charAt(0) + severity.slice(1).toLowerCase()}
              count={counts[severity]}
            />
          ) : null,
        )}
      </div>

      {visibleFindings.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-4 py-6 text-center text-[13px] text-muted-foreground">
          No findings match this severity.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="divide-y divide-border">
            {visibleFindings.map((finding) => (
              <FindingRow key={finding.id} finding={finding} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        active
          ? "bg-secondary text-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
      <span
        className={cn(
          "tabular-nums",
          active ? "text-muted-foreground" : "text-muted-foreground/60",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function FindingRow({ finding }: { finding: ReviewFinding }) {
  return (
    <article className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={finding.severity} />
        <span className="text-[11px] text-muted-foreground">
          {finding.category}
        </span>
        {finding.githubCommentId ? (
          <span className="text-[11px] text-success">
            Inline GitHub comment posted
          </span>
        ) : null}
      </div>

      <h3 className="mt-2 text-[13px] font-medium leading-snug text-foreground">
        {finding.title}
      </h3>
      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
        {formatFileLocation(
          finding.filePath,
          finding.startLine,
          finding.endLine,
        )}
      </p>

      {finding.description ? (
        <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {finding.description}
        </p>
      ) : null}

      {finding.suggestion ? (
        <div className="mt-3 rounded-md border border-success/15 bg-success/[0.04] p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-success">
            <Lightbulb className="size-3.5" />
            Suggested fix
          </p>
          <p className="mt-1 text-[13px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {finding.suggestion}
          </p>
        </div>
      ) : null}

      {finding.codeSnippet ? <CodeSnippet code={finding.codeSnippet} /> : null}
    </article>
  );
}

function CodeSnippet({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access may be unavailable in insecure contexts.
    }
  }

  return (
    <div className="mt-3 overflow-hidden rounded-md border border-border bg-background">
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
        <span className="text-[10px] font-medium text-muted-foreground">
          Code snippet
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={copy}
          aria-label="Copy code snippet"
          className="size-6"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-muted-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}
