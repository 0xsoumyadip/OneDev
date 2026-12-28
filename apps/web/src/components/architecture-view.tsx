"use client";

import { useState } from "react";
import { Braces, Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function formatKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\w/, (character) => character.toUpperCase());
}

function isPrimitive(value: unknown): value is string | number | boolean | null {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function PrimitiveValue({ value }: { value: string | number | boolean | null }) {
  if (value === null) {
    return <span className="text-muted-foreground/60">null</span>;
  }
  if (typeof value === "string") {
    return (
      <span className="whitespace-pre-wrap text-muted-foreground">{value}</span>
    );
  }
  if (typeof value === "number") {
    return <span className="font-mono text-warning">{value}</span>;
  }
  return (
    <span
      className={cn(
        "font-mono",
        value ? "text-success" : "text-destructive",
      )}
    >
      {String(value)}
    </span>
  );
}

function JsonNode({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (isPrimitive(value)) {
    return <PrimitiveValue value={value} />;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return (
        <span className="font-mono text-xs text-muted-foreground/60">[]</span>
      );
    }

    if (value.every(isPrimitive)) {
      return (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((item, index) => (
            <li
              key={index}
              className="rounded border border-border bg-secondary/50 px-1.5 py-0.5 text-[11px] text-muted-foreground"
            >
              <PrimitiveValue value={item} />
            </li>
          ))}
        </ul>
      );
    }

    return (
      <ol className="space-y-2 border-l border-border pl-3">
        {value.map((item, index) => (
          <li key={index} className="text-[13px] leading-relaxed">
            {isPrimitive(item) ? (
              <PrimitiveValue value={item} />
            ) : (
              <JsonNode value={item} depth={depth + 1} />
            )}
          </li>
        ))}
      </ol>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      return (
        <span className="font-mono text-xs text-muted-foreground/60">
          {"{}"}
        </span>
      );
    }

    return (
      <dl className={cn("space-y-3", depth > 0 && "border-l border-border pl-3")}>
        {entries.map(([key, nested]) => (
          <div key={key} className="space-y-1">
            <dt className="text-[11px] font-medium text-muted-foreground">
              {formatKey(key)}
            </dt>
            <dd className="text-[13px] leading-relaxed">
              <JsonNode value={nested} depth={depth + 1} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return null;
}

export function ArchitectureView({ data }: { data: unknown }) {
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState(false);

  if (
    data === null ||
    data === undefined ||
    (typeof data === "object" && Object.keys(data as object).length === 0)
  ) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card/30 px-6 py-8 text-center">
        <Braces className="size-4 text-muted-foreground" />
        <p className="text-[13px] text-muted-foreground">
          No architecture overview was returned.
        </p>
      </div>
    );
  }

  const entries =
    typeof data === "object" && !Array.isArray(data)
      ? Object.entries(data as Record<string, unknown>)
      : [["overview", data] as const];

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access may be unavailable in insecure contexts.
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setRaw((value) => !value)}
        >
          <Braces />
          {raw ? "Structured view" : "Raw JSON"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={copyJson}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy JSON"}
        </Button>
      </div>

      {raw ? (
        <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
          <code>{JSON.stringify(data, null, 2)}</code>
        </pre>
      ) : (
        <div className="divide-y divide-border rounded-md border border-border">
          {entries.map(([key, value]) => (
            <section key={key} className="p-3.5">
              <h3 className="mb-2.5 text-[11px] font-medium text-muted-foreground">
                {formatKey(key)}
              </h3>
              <div className="text-[13px] leading-relaxed text-muted-foreground">
                <JsonNode value={value} />
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
