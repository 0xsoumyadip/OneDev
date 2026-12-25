import { z } from "zod";

export const visibilityTypeSchema = z.enum(["PUBLIC", "PRIVATE"]);

export const analysisStatusSchema = z.enum([
  "PENDING",
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

export const reviewStatusSchema = z.enum([
  "PENDING",
  "QUEUED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

export const findingSeveritySchema = z.enum([
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
  "INFO",
]);

export const pullRequestStateSchema = z.enum(["OPEN", "CLOSED", "MERGED"]);

export const githubAccountTypeSchema = z.enum(["User", "Organization"]);
