import type { RepositoryIndex } from "../services/indexer";

export interface DiffFileLines {
  paths: Set<string>;
  linesByPath: Map<string, Set<number>>;
}

function stripDiffPrefix(value: string): string {
  const trimmed = value.trim();

  if (trimmed === "/dev/null") {
    return trimmed;
  }

  return trimmed.replace(/^[ab]\//, "");
}

export function collectDiffLines(diff: string): DiffFileLines {
  const paths = new Set<string>();
  const linesByPath = new Map<string, Set<number>>();
  const lines = diff.split(/\r?\n/);

  let currentPath: string | null = null;
  let newLine = 0;
  let inHunk = false;

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      inHunk = false;
      currentPath = null;
      continue;
    }

    if (!inHunk && line.startsWith("+++ ")) {
      currentPath = stripDiffPrefix(line.slice(4));

      if (currentPath !== "/dev/null" && currentPath.length > 0) {
        paths.add(currentPath);

        if (!linesByPath.has(currentPath)) {
          linesByPath.set(currentPath, new Set());
        }
      } else {
        currentPath = null;
      }

      continue;
    }

    if (line.startsWith("@@ ")) {
      const match = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);

      if (!match || currentPath === null) {
        inHunk = false;
        continue;
      }

      newLine = Number(match[1]);
      inHunk = true;
      continue;
    }

    if (!inHunk || currentPath === null) {
      continue;
    }

    if (line.startsWith("\\")) {
      continue;
    }

    const prefix = line[0];

    if (prefix === "+") {
      linesByPath.get(currentPath)?.add(newLine);
      newLine += 1;
    } else if (prefix === " ") {
      linesByPath.get(currentPath)?.add(newLine);
      newLine += 1;
    } else if (prefix === "-") {
      // Deleted line: does not advance the new-file line counter.
    } else if (prefix === undefined) {
      // Blank line in diff context counts as a context line with one space normally;
      // tolerate trailing whitespace-stripped empty lines without advancing.
    }
  }

  return { paths, linesByPath };
}

export function isLineInDiff(
  diffLines: DiffFileLines,
  filePath: string,
  line: number | null,
): line is number {
  if (line === null || line < 1) {
    return false;
  }

  return diffLines.linesByPath.get(filePath)?.has(line) ?? false;
}

export function indexHasPath(index: RepositoryIndex, filePath: string): boolean {
  return index.files.includes(filePath);
}
