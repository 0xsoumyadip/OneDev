import { describe, expect, test } from "bun:test";

import {
  formatDateTime,
  formatDuration,
  formatFileLocation,
  formatNumber,
  formatRelativeTime,
  formatScore,
  formatSha,
} from "../src/lib/format";
import { getInitials, pluralize } from "../src/lib/utils";
import { isActiveStatus } from "../src/lib/types";

describe("format helpers", () => {
  test("formatSha truncates long SHAs and handles missing values", () => {
    expect(formatSha("abcdef1234567890")).toBe("abcdef12…");
    expect(formatSha("abc")).toBe("abc");
    expect(formatSha("abcdef1234567890", 10)).toBe("abcdef1234…");
    expect(formatSha(null)).toBe("—");
  });

  test("formatFileLocation renders line ranges", () => {
    expect(formatFileLocation("src/index.ts", null, null)).toBe("src/index.ts");
    expect(formatFileLocation("src/index.ts", 12, null)).toBe("src/index.ts:12");
    expect(formatFileLocation("src/index.ts", 12, 12)).toBe(
      "src/index.ts:12",
    );
    expect(formatFileLocation("src/index.ts", 12, 18)).toBe(
      "src/index.ts:12-18",
    );
  });

  test("formatDuration handles ms, seconds, and minutes", () => {
    expect(formatDuration(450)).toBe("450ms");
    expect(formatDuration(2300)).toBe("2.3s");
    expect(formatDuration(72000)).toBe("1m 12s");
    expect(formatDuration(null)).toBe("—");
  });

  test("formatScore, formatNumber, and dates handle values", () => {
    expect(formatScore(86.4)).toBe("86");
    expect(formatScore(null)).toBe("—");
    expect(formatNumber(1234)).toBe("1,234");
    expect(formatNumber(null)).toBe("—");
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("—");
    expect(formatDateTime("2026-01-02T03:04:05.000Z")).toContain("2026");
    expect(formatRelativeTime(null)).toBe("Never");
    expect(formatRelativeTime("not-a-date")).toBe("Never");
  });

  test("formatRelativeTime describes past times", () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    expect(formatRelativeTime(fiveMinutesAgo)).toBe("5 minutes ago");
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    expect(formatRelativeTime(twoHoursAgo)).toBe("2 hours ago");
  });
});

describe("utility helpers", () => {
  test("getInitials derives initials from names", () => {
    expect(getInitials("Soumya Das")).toBe("SD");
    expect(getInitials("madonna")).toBe("MA");
    expect(getInitials("")).toBe("?");
    expect(getInitials(null)).toBe("?");
  });

  test("pluralize handles singular and plural", () => {
    expect(pluralize(1, "finding")).toBe("1 finding");
    expect(pluralize(2, "finding")).toBe("2 findings");
    expect(pluralize(0, "repository", "repositories")).toBe("0 repositories");
  });

  test("isActiveStatus only treats queued and running as active", () => {
    expect(isActiveStatus("PENDING")).toBe(true);
    expect(isActiveStatus("QUEUED")).toBe(true);
    expect(isActiveStatus("RUNNING")).toBe(true);
    expect(isActiveStatus("COMPLETED")).toBe(false);
    expect(isActiveStatus("FAILED")).toBe(false);
    expect(isActiveStatus("CANCELLED")).toBe(false);
  });
});
