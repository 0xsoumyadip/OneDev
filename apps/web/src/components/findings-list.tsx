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
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-black/20 px-6 py-10 text-center">
        <span className="flex size-10 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
          <ShieldCheck className="size-5" />
        </span>
        <p className="text-sm font-medium text-foreground">No findings</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          OneDev did not report any issues for this snapshot.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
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
        <p className="rounded-lg border border-border bg-black/20 px-4 py-6 text-center text-sm text-muted-foreground">
          No findings match this severity.
        </p>
      ) : (
        <div className="space-y-3">
          {visibleFindings.map((finding) => (
            <FindingCard key={finding.id} finding={finding} />
          ))}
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
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        active
          ? "border-primary/40 bg-primary/10 text-primary"
          : "border-border bg-transparent text-muted-foreground hover:border-white/15 hover:text-foreground",
      )}
    >
      {label}
      <span
        className={cn(
          "tabular-nums",
          active ? "text-primary/80" : "text-muted-foreground/70",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function FindingCard({ finding }: { finding: ReviewFinding }) {
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card/70">
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <span className="rounded-md border border-border bg-black/30 px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
            {finding.category}
          </span>
          {finding.githubCommentId ? (
            <span className="text-[11px] text-emerald-300/80">
              Inline GitHub comment posted
            </span>
          ) : null}
        </div>

        <div>
          <h3 className="text-sm font-semibold leading-snug text-foreground">
            {finding.title}
          </h3>
          <p className="mt-1 font-mono text-xs text-primary/90">
            {formatFileLocation(
              finding.filePath,
              finding.startLine,
              finding.endLine,
            )}
          </p>
        </div>

        {finding.description ? (
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
            {finding.description}
          </p>
        ) : null}

        {finding.suggestion ? (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3">
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-emerald-300 uppercase">
              <Lightbulb className="size-3.5" />
              Suggested fix
            </p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
              {finding.suggestion}
            </p>
          </div>
        ) : null}

        {finding.codeSnippet ? <CodeSnippet code={finding.codeSnippet} /> : null}
      </div>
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
    <div className="relative overflow-hidden rounded-lg border border-border bg-black/50">
      <div className="flex items-center justify-between border-b border-border/70 px-3 py-1.5">
        <span className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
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
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-zinc-300">
        <code>{code}</code>
      </pre>
    </div>
  );
}
