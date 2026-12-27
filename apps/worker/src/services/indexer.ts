import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { getWorkerConfig } from "../config";
import { withRepositoryCheckout } from "./git";

export interface IndexedManifest {
  path: string;
  content: string;
}

export interface IndexedExcerpt {
  path: string;
  language: string;
  content: string;
}

export interface RepositoryIndex {
  version: 1;
  repositoryId: string;
  commitSha: string;
  generatedAt: string;
  fileCount: number;
  languages: Record<string, number>;
  files: string[];
  manifests: IndexedManifest[];
  excerpts: IndexedExcerpt[];
}

const MAX_FILES = 5000;
const MAX_DEPTH = 12;
const MAX_MANIFESTS = 25;
const MAX_MANIFEST_CHARS = 8000;
const MAX_EXCERPTS = 30;
const MAX_EXCERPT_CHARS = 4000;
const MAX_EXCERPT_TOTAL_CHARS = 80_000;
const MAX_SOURCE_FILE_BYTES = 200_000;

const IGNORED_DIRS = new Set([
  ".git",
  ".turbo",
  ".next",
  ".nuxt",
  ".venv",
  ".idea",
  ".vscode",
  "node_modules",
  "bower_components",
  "dist",
  "build",
  "out",
  "coverage",
  "vendor",
  "target",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".gradle",
  "tmp",
  "temp",
]);

const LANGUAGE_BY_EXT: Record<string, string> = {
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".mts": "TypeScript",
  ".cts": "TypeScript",
  ".js": "JavaScript",
  ".jsx": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".py": "Python",
  ".go": "Go",
  ".rs": "Rust",
  ".java": "Java",
  ".kt": "Kotlin",
  ".kts": "Kotlin",
  ".rb": "Ruby",
  ".php": "PHP",
  ".cs": "C#",
  ".c": "C",
  ".h": "C",
  ".cpp": "C++",
  ".cc": "C++",
  ".cxx": "C++",
  ".hpp": "C++",
  ".swift": "Swift",
  ".scala": "Scala",
  ".dart": "Dart",
  ".lua": "Lua",
  ".sh": "Shell",
  ".bash": "Shell",
  ".zsh": "Shell",
  ".sql": "SQL",
  ".graphql": "GraphQL",
  ".gql": "GraphQL",
  ".vue": "Vue",
  ".svelte": "Svelte",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".sass": "Sass",
  ".less": "Less",
  ".json": "JSON",
  ".yaml": "YAML",
  ".yml": "YAML",
  ".toml": "TOML",
  ".xml": "XML",
  ".md": "Markdown",
  ".mdx": "Markdown",
  ".proto": "Protobuf",
  ".tf": "Terraform",
};

const SOURCE_LANGUAGES = new Set([
  "TypeScript",
  "JavaScript",
  "Python",
  "Go",
  "Rust",
  "Java",
  "Kotlin",
  "Ruby",
  "PHP",
  "C#",
  "C",
  "C++",
  "Swift",
  "Scala",
  "Dart",
  "Lua",
  "Shell",
  "SQL",
  "GraphQL",
  "Vue",
  "Svelte",
  "HTML",
  "CSS",
  "SCSS",
  "Sass",
  "Less",
  "Protobuf",
]);

const MANIFEST_BASENAMES = new Set([
  "package.json",
  "package-lock.json",
  "pnpm-workspace.yaml",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "turbo.json",
  "tsconfig.json",
  "vite.config.ts",
  "next.config.js",
  "next.config.mjs",
  "next.config.ts",
  "webpack.config.js",
  "rollup.config.js",
  "makefile",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  "compose.yml",
  "compose.yaml",
  "pyproject.toml",
  "setup.py",
  "setup.cfg",
  "pipfile",
  "poetry.lock",
  "requirements.txt",
  "go.mod",
  "go.sum",
  "cargo.toml",
  "cargo.lock",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "settings.gradle.kts",
  "gemfile",
  "gemfile.lock",
  "composer.json",
  "composer.lock",
  "mix.exs",
  "pubspec.yaml",
  "environment.yml",
]);

const MANIFEST_PATTERNS = [
  /^readme(?:\.[^.]+)?$/i,
  /^requirements[^/]*\.txt$/i,
  /^dockerfile(?:\..+)?$/i,
  /^docker-compose(?:\..+)?\.ya?ml$/i,
];

export function languageForPath(filePath: string): string {
  return LANGUAGE_BY_EXT[extname(filePath).toLowerCase()] ?? "Other";
}

function isManifestPath(filePath: string): boolean {
  const name = basename(filePath);
  return (
    MANIFEST_BASENAMES.has(name.toLowerCase()) ||
    MANIFEST_PATTERNS.some((pattern) => pattern.test(name))
  );
}

function isSourcePath(filePath: string): boolean {
  return SOURCE_LANGUAGES.has(languageForPath(filePath));
}

async function walkFiles(root: string): Promise<string[]> {
  const files: string[] = [];

  async function walk(dir: string, relativeDir: string, depth: number) {
    if (files.length >= MAX_FILES || depth > MAX_DEPTH) {
      return;
    }

    let entries;

    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (files.length >= MAX_FILES) {
        break;
      }

      const relativePath = relativeDir
        ? `${relativeDir}/${entry.name}`
        : entry.name;

      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(join(dir, entry.name), relativePath, depth + 1);
        }
      } else if (entry.isFile()) {
        files.push(relativePath);
      }
    }
  }

  await walk(root, "", 0);
  return files;
}

async function readTextFile(
  fullPath: string,
  maxBytes: number,
): Promise<string | null> {
  try {
    const fileStat = await stat(fullPath);

    if (!fileStat.isFile() || fileStat.size === 0 || fileStat.size > maxBytes) {
      return null;
    }

    const buffer = await readFile(fullPath);

    if (buffer.includes(0)) {
      return null;
    }

    return buffer.toString("utf8");
  } catch {
    return null;
  }
}

function depthOf(filePath: string): number {
  return filePath.split("/").length;
}

function sourcePriority(filePath: string): number {
  let score = depthOf(filePath) * 10;

  if (
    /(?:^|\/)(?:index|main|app|server|routes?|controllers?|services?|models?|schema|config|setup)[^/]*\.[^.]+$/i.test(
      filePath,
    )
  ) {
    score -= 5;
  }

  if (/(?:\.test|\.spec)\.[^.]+$/i.test(filePath) || filePath.includes("/tests/")) {
    score += 10;
  }

  if (filePath.startsWith("docs/") || filePath.includes("/examples/")) {
    score += 5;
  }

  return score;
}

export async function buildRepositoryIndex(options: {
  repositoryId: string;
  commitSha: string;
  workdir: string;
}): Promise<RepositoryIndex> {
  const files = await walkFiles(options.workdir);
  const languages: Record<string, number> = {};

  for (const filePath of files) {
    const language = languageForPath(filePath);
    languages[language] = (languages[language] ?? 0) + 1;
  }

  const manifestPaths = files
    .filter((filePath) => isManifestPath(filePath))
    .sort(
      (a, b) => depthOf(a) - depthOf(b) || a.localeCompare(b),
    )
    .slice(0, MAX_MANIFESTS);

  const manifests: IndexedManifest[] = [];

  for (const manifestPath of manifestPaths) {
    const content = await readTextFile(
      join(options.workdir, manifestPath),
      MAX_SOURCE_FILE_BYTES,
    );

    if (content !== null) {
      manifests.push({
        path: manifestPath,
        content: content.slice(0, MAX_MANIFEST_CHARS),
      });
    }
  }

  const sourcePaths = files
    .filter((filePath) => isSourcePath(filePath))
    .sort(
      (a, b) =>
        sourcePriority(a) - sourcePriority(b) || a.localeCompare(b),
    )
    .slice(0, MAX_EXCERPTS);

  const excerpts: IndexedExcerpt[] = [];
  let totalExcerptChars = 0;

  for (const sourcePath of sourcePaths) {
    if (totalExcerptChars >= MAX_EXCERPT_TOTAL_CHARS) {
      break;
    }

    const content = await readTextFile(
      join(options.workdir, sourcePath),
      MAX_SOURCE_FILE_BYTES,
    );

    if (content === null) {
      continue;
    }

    const remaining = MAX_EXCERPT_TOTAL_CHARS - totalExcerptChars;
    const excerpt = content.slice(0, Math.min(MAX_EXCERPT_CHARS, remaining));

    if (excerpt.trim().length === 0) {
      continue;
    }

    excerpts.push({
      path: sourcePath,
      language: languageForPath(sourcePath),
      content: excerpt,
    });
    totalExcerptChars += excerpt.length;
  }

  return {
    version: 1,
    repositoryId: options.repositoryId,
    commitSha: options.commitSha,
    generatedAt: new Date().toISOString(),
    fileCount: files.length,
    languages,
    files,
    manifests,
    excerpts,
  };
}

function indexPath(repositoryId: string, commitSha: string): string {
  return join(
    getWorkerConfig().cacheDir,
    "indexes",
    repositoryId,
    `${commitSha}.json`,
  );
}

export async function readCachedRepositoryIndex(
  repositoryId: string,
  commitSha: string,
): Promise<RepositoryIndex | null> {
  try {
    const raw = await readFile(indexPath(repositoryId, commitSha), "utf8");
    const parsed = JSON.parse(raw) as Partial<RepositoryIndex>;

    if (
      parsed.version !== 1 ||
      parsed.repositoryId !== repositoryId ||
      parsed.commitSha !== commitSha ||
      !Array.isArray(parsed.files) ||
      !Array.isArray(parsed.manifests) ||
      !Array.isArray(parsed.excerpts)
    ) {
      return null;
    }

    return parsed as RepositoryIndex;
  } catch {
    return null;
  }
}

export async function writeRepositoryIndex(
  index: RepositoryIndex,
): Promise<string> {
  const filePath = indexPath(index.repositoryId, index.commitSha);
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  await mkdir(dirname(filePath), { recursive: true });

  try {
    await writeFile(tempPath, JSON.stringify(index), "utf8");
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }

  return filePath;
}

export interface EnsureRepositoryIndexOptions {
  repositoryId: string;
  repositoryUrl: string;
  token: string | null;
  ref: string;
  commitSha?: string;
}

export async function ensureRepositoryIndex(
  options: EnsureRepositoryIndexOptions,
): Promise<RepositoryIndex> {
  if (options.commitSha) {
    const cached = await readCachedRepositoryIndex(
      options.repositoryId,
      options.commitSha,
    );

    if (cached) {
      return cached;
    }
  }

  return withRepositoryCheckout(
    {
      repositoryUrl: options.repositoryUrl,
      token: options.token,
      ref: options.commitSha ?? options.ref,
    },
    async (workdir, resolvedCommitSha) => {
      const cached = await readCachedRepositoryIndex(
        options.repositoryId,
        resolvedCommitSha,
      );

      if (cached) {
        return cached;
      }

      const index = await buildRepositoryIndex({
        repositoryId: options.repositoryId,
        commitSha: resolvedCommitSha,
        workdir,
      });

      await writeRepositoryIndex(index);
      return index;
    },
  );
}
