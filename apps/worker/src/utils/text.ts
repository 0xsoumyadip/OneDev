export function truncateText(text: string, maxChars: number): string {
  if (maxChars <= 0) {
    return "";
  }

  if (text.length <= maxChars) {
    return text;
  }

  const suffix = "\n...[truncated]";

  if (maxChars <= suffix.length) {
    return text.slice(0, maxChars);
  }

  return `${text.slice(0, maxChars - suffix.length)}${suffix}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
