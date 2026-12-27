"use client";

import { useState } from "react";
import { Check, Copy, Braces } from "lucide-react";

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
  if (value === null) return <span className="text-zinc-500">null</span>;
  if (typeof value === "string") {
    return (
      <span className="whitespace-pre-wrap text-zinc-300">{value}</span>
    );
  }
  if (typeof value === "number") {
    return <span className="font-mono text-amber-300">{value}</span>;
  }
  return (
    <span
      className={cn(
        "font-mono",
        value ? "text-emerald-300" : "text-rose-300",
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
      return <span className="font-mono text-xs text-zinc-500">[]</span>;
    }

    if (value.every(isPrimitive)) {
      return (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((item, index) => (
            <li
              key={index}
              className="rounded-md border border-border bg-black/30 px-2 py-1 text-xs text-zinc-300"
            >
              <PrimitiveValue value={item} />
            </li>
          ))}
        </ul>
      );
    }

    return (
      <ol className="space-y-2 border-l border-border/80 pl-3">
        {value.map((item, index) => (
          <li key={index} className="text-sm leading-relaxed">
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
      return <span className="font-mono text-xs text-zinc-500">{"{}"}</span>;
    }

    return (
      <dl className={cn("space-y-3", depth > 0 && "border-l border-border/70 pl-3")}>
        {entries.map(([key, nested]) => (
          <div key={key} className="space-y-1">
            <dt className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              {formatKey(key)}
            </dt>
            <dd className="text-sm leading-relaxed">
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
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-black/20 px-6 py-8 text-center">
        <Braces className="size-5 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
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
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setRaw((value) => !value)}
        >
          <Braces />
          {raw ? "Structured view" : "Raw JSON"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={copyJson}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy JSON"}
        </Button>
      </div>

      {raw ? (
        <pre className="overflow-x-auto rounded-xl border border-border bg-black/50 p-4 text-xs leading-relaxed text-zinc-300">
          <code>{JSON.stringify(data, null, 2)}</code>
        </pre>
      ) : (
        <div className="space-y-3">
          {entries.map(([key, value]) => (
            <section
              key={key}
              className="rounded-xl border border-border bg-black/20 p-4"
            >
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-primary/90 uppercase">
                <Braces className="size-3.5" />
                {formatKey(key)}
              </h3>
              <div className="text-sm leading-relaxed text-zinc-300">
                <JsonNode value={value} />
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
