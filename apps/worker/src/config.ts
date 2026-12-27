import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REASONING_EFFORTS = ["none", "low", "medium", "high", "max"] as const;
export type SarvamReasoningEffort = (typeof REASONING_EFFORTS)[number];

export function loadWorkerEnv(): void {
  try {
    process.loadEnvFile(fileURLToPath(new URL("../.env", import.meta.url)));
  } catch {
    // .env is optional; environment variables may be provided externally.
  }
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is not set`);
  }

  return value;
}

function intEnv(
  name: string,
  fallback: number,
  options: { min?: number } = {},
): number {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }

  const value = Number(raw);
  const min = options.min ?? 0;

  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}`);
  }

  return value;
}

function floatEnv(
  name: string,
  fallback: number,
  options: { min?: number; max?: number } = {},
): number {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }

  const value = Number(raw);
  const min = options.min ?? Number.NEGATIVE_INFINITY;
  const max = options.max ?? Number.POSITIVE_INFINITY;

  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}`);
  }

  return value;
}

function reasoningEffortEnv(
  fallback: SarvamReasoningEffort = "low",
): SarvamReasoningEffort {
  const raw = process.env.SARVAM_REASONING_EFFORT?.trim().toLowerCase();

  if (!raw) {
    return fallback;
  }

  if (!REASONING_EFFORTS.includes(raw as SarvamReasoningEffort)) {
    throw new Error(
      `SARVAM_REASONING_EFFORT must be one of ${REASONING_EFFORTS.join(", ")}`,
    );
  }

  return raw as SarvamReasoningEffort;
}

export interface GithubConfig {
  appId: string;
  privateKey: string;
  apiBaseUrl: string;
}

export function getGithubConfig(): GithubConfig {
  const appId = requiredEnv("GITHUB_APP_ID");
  const inlineKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim();
  let privateKey: string;

  if (inlineKey) {
    privateKey = inlineKey.replace(/\\n/g, "\n");
  } else {
    const keyPath = requiredEnv("GITHUB_APP_PRIVATE_KEY_PATH");

    try {
      privateKey = readFileSync(keyPath, "utf8");
    } catch (error) {
      throw new Error(
        `Unable to read GITHUB_APP_PRIVATE_KEY_PATH: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (!privateKey.includes("BEGIN") || !privateKey.includes("PRIVATE KEY")) {
    throw new Error("GitHub App private key is not a valid PEM key");
  }

  return {
    appId,
    privateKey,
    apiBaseUrl: (
      process.env.GITHUB_API_BASE_URL?.trim() || "https://api.github.com"
    ).replace(/\/+$/, ""),
  };
}

export interface SarvamConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxTokens: number;
  temperature: number;
  reasoningEffort: SarvamReasoningEffort;
  maxRetries: number;
  retryBaseMs: number;
  maxInputChars: number;
  maxDiffChars: number;
}

export function getSarvamConfig(): SarvamConfig {
  return {
    apiKey: requiredEnv("SARVAM_API_KEY"),
    baseUrl: (
      process.env.SARVAM_BASE_URL?.trim() || "https://api.sarvam.ai/v2"
    ).replace(/\/+$/, ""),
    model: process.env.SARVAM_MODEL?.trim() || "sarvam-105b",
    timeoutMs: intEnv("SARVAM_TIMEOUT_MS", 180_000, { min: 1000 }),
    maxTokens: intEnv("SARVAM_MAX_TOKENS", 8192, { min: 256 }),
    temperature: floatEnv("SARVAM_TEMPERATURE", 0.2, { min: 0, max: 2 }),
    reasoningEffort: reasoningEffortEnv("low"),
    maxRetries: intEnv("SARVAM_MAX_RETRIES", 2, { min: 0 }),
    retryBaseMs: intEnv("SARVAM_RETRY_BASE_MS", 1000, { min: 0 }),
    maxInputChars: intEnv("SARVAM_MAX_INPUT_CHARS", 180_000, { min: 1000 }),
    maxDiffChars: intEnv("SARVAM_MAX_DIFF_CHARS", 80_000, { min: 1000 }),
  };
}

export interface WorkerConfig {
  cacheDir: string;
  pollIntervalSeconds: number;
}

export function getWorkerConfig(): WorkerConfig {
  return {
    cacheDir:
      process.env.WORKER_CACHE_DIR?.trim() ||
      join(tmpdir(), "onedev-worker-cache"),
    pollIntervalSeconds: intEnv("WORKER_POLL_INTERVAL_SECONDS", 2, { min: 1 }),
  };
}

export function validateWorkerEnv() {
  requiredEnv("DATABASE_URL");
  return {
    github: getGithubConfig(),
    sarvam: getSarvamConfig(),
    worker: getWorkerConfig(),
  };
}
