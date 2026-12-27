export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })} · ${date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelativeTime(value?: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";

  const diffMs = Date.now() - date.getTime();
  const future = diffMs < 0;
  const absSeconds = Math.floor(Math.abs(diffMs) / 1000);

  const units: Array<[string, number]> = [
    ["year", 365 * 24 * 60 * 60],
    ["month", 30 * 24 * 60 * 60],
    ["day", 24 * 60 * 60],
    ["hour", 60 * 60],
    ["minute", 60],
  ];

  for (const [unit, seconds] of units) {
    if (absSeconds >= seconds) {
      const amount = Math.floor(absSeconds / seconds);
      return future
        ? `in ${amount} ${unit}${amount === 1 ? "" : "s"}`
        : `${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
    }
  }

  return "just now";
}

export function formatSha(sha?: string | null, length = 8): string {
  if (!sha) return "—";
  return sha.length > length ? `${sha.slice(0, length)}…` : sha;
}

export function formatDuration(ms?: number | null): string {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1000) return `${ms}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.round(seconds % 60);
  return `${minutes}m ${remaining}s`;
}

export function formatNumber(value?: number | null): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatFileLocation(
  filePath: string,
  startLine?: number | null,
  endLine?: number | null,
): string {
  if (!startLine) return filePath;
  if (!endLine || endLine === startLine) return `${filePath}:${startLine}`;
  return `${filePath}:${startLine}-${endLine}`;
}

export function formatScore(score?: number | null): string {
  if (score === null || score === undefined) return "—";
  return `${Math.round(score)}`;
}
