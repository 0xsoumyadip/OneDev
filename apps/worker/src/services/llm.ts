import { z } from "zod";
import { getSarvamConfig } from "../config";
import { logger } from "../logger";
import { errorMessage, sleep } from "../utils/text";

export class LlmError extends Error {
  status?: number;
  code?: string;
  requestId?: string;
  retryable: boolean;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      requestId?: string;
      retryable: boolean;
    },
  ) {
    super(message);
    this.name = "LlmError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.retryable = options.retryable;
  }
}

export interface GenerateJsonOptions<T> {
  system: string;
  prompt: string;
  schemaName: string;
  schema: z.ZodType<T>;
}

export interface GenerateJsonResult<T> {
  data: T;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  durationMs: number;
}

interface SarvamResponse {
  model?: string;
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
      refusal?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

function parseApiError(body: string): {
  message: string;
  code?: string;
  requestId?: string;
} {
  try {
    const parsed = JSON.parse(body) as {
      error?: {
        message?: string;
        code?: string;
        request_id?: string;
      };
    };

    return {
      message: parsed.error?.message || body.slice(0, 500),
      code: parsed.error?.code,
      requestId: parsed.error?.request_id,
    };
  } catch {
    return { message: body.slice(0, 500) };
  }
}

function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);

  return fenced?.[1] ?? trimmed;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export async function generateJson<T>(
  options: GenerateJsonOptions<T>,
): Promise<GenerateJsonResult<T>> {
  const config = getSarvamConfig();
  const jsonSchema = z.toJSONSchema(options.schema);
  const messages: ChatMessage[] = [
    { role: "system", content: options.system },
    { role: "user", content: options.prompt },
  ];

  let lastError: unknown;

  for (let attempt = 0; attempt <= config.maxRetries; attempt += 1) {
    const startedAt = Date.now();

    try {
      let response: Response;

      try {
        response = await fetch(`${config.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "api-subscription-key": config.apiKey,
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            temperature: config.temperature,
            max_tokens: config.maxTokens,
            reasoning_effort: config.reasoningEffort,
            response_format: {
              type: "json_schema",
              json_schema: {
                name: options.schemaName,
                strict: true,
                schema: jsonSchema,
              },
            },
          }),
          signal: AbortSignal.timeout(config.timeoutMs),
        });
      } catch (error) {
        throw new LlmError(`Sarvam request failed: ${errorMessage(error)}`, {
          retryable: true,
        });
      }

      const responseText = await response.text();

      if (!response.ok) {
        const parsed = parseApiError(responseText);

        throw new LlmError(
          `Sarvam request failed (${response.status}): ${parsed.message}`,
          {
            status: response.status,
            code: parsed.code,
            requestId: parsed.requestId,
            retryable: isRetryableStatus(response.status),
          },
        );
      }

      let payload: SarvamResponse;

      try {
        payload = JSON.parse(responseText) as SarvamResponse;
      } catch {
        throw new LlmError("Sarvam response was not valid JSON", {
          status: response.status,
          retryable: true,
        });
      }

      const choice = payload.choices?.[0];

      if (!choice) {
        throw new LlmError("Sarvam response contained no choices", {
          retryable: true,
        });
      }

      if (choice.finish_reason === "length") {
        if (attempt < config.maxRetries) {
          messages[0] = {
            role: "system",
            content: `${messages[0]?.content ?? ""} The previous attempt was cut off at the token limit. Return a shorter, complete JSON object: keep the answer concise, avoid repetition, leave architectureJson empty and findings empty unless the Task explicitly needs them.`,
          };
        }

        throw new LlmError(
          "Sarvam response was truncated because max_tokens was exhausted",
          { retryable: true },
        );
      }

      const content = choice.message?.content;

      if (typeof content !== "string" || content.trim().length === 0) {
        const refusal = choice.message?.refusal;
        throw new LlmError(
          refusal
            ? `Sarvam refused the request: ${refusal}`
            : "Sarvam response contained no content",
          { retryable: false },
        );
      }

      let data: T;

      try {
        const parsedJson: unknown = JSON.parse(extractJson(content));
        data = options.schema.parse(parsedJson);
      } catch (error) {
        const invalidOutputError = new LlmError(
          `Sarvam output did not match the required schema: ${errorMessage(error)}`,
          { retryable: true },
        );

        if (attempt < config.maxRetries) {
          messages.push({ role: "assistant", content });
          messages.push({
            role: "user",
            content:
              "Your previous response was invalid JSON or did not match the required schema. Return only valid JSON that matches the required schema.",
          });
        }

        throw invalidOutputError;
      }

      return {
        data,
        model: payload.model || config.model,
        inputTokens:
          typeof payload.usage?.prompt_tokens === "number"
            ? payload.usage.prompt_tokens
            : null,
        outputTokens:
          typeof payload.usage?.completion_tokens === "number"
            ? payload.usage.completion_tokens
            : null,
        durationMs: Date.now() - startedAt,
      };
    } catch (error) {
      lastError = error;
      const llmError =
        error instanceof LlmError
          ? error
          : new LlmError(errorMessage(error), { retryable: true });

      if (!llmError.retryable || attempt >= config.maxRetries) {
        throw llmError;
      }

      const delayMs = Math.min(
        config.retryBaseMs * 2 ** attempt,
        30_000,
      );

      logger.warn("Sarvam request failed, retrying", {
        attempt: attempt + 1,
        maxRetries: config.maxRetries,
        delayMs,
        status: llmError.status,
        error: llmError,
      });

      if (delayMs > 0) {
        await sleep(delayMs);
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new LlmError("Sarvam request failed", { retryable: false });
}
