import "server-only";

import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { getServerEnv } from "@/lib/server/env";
import { ApiError } from "@/lib/server/firebase-admin";

export interface GeminiPartInput {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiStructuredRequest {
  systemInstruction: string;
  parts: GeminiPartInput[];
  responseSchema: Schema;
  temperature?: number;
  model?: string;
}

export interface GeminiGateway {
  isConfigured(): boolean;
  getModelName(): string;
  generateStructuredJson<T>(req: GeminiStructuredRequest): Promise<T>;
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const status = (err as { status?: number; code?: number | string }).status;
  const code = (err as { code?: number | string }).code;
  const msg = String((err as { message?: string }).message ?? "").toLowerCase();

  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (code === "ECONNRESET" || code === "ETIMEDOUT" || code === "EAI_AGAIN") {
    return true;
  }
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("unavailable") ||
    msg.includes("timeout")
  );
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 300;
  const timeoutMs = options.timeoutMs ?? 20_000;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new ApiError(504, "AI_TIMEOUT", "Gemini API request timed out.")),
            timeoutMs
          )
        ),
      ]);
      return result;
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !isRetryableError(err)) {
        break;
      }
      const jitter = Math.floor(Math.random() * 120);
      const delay = baseDelayMs * 2 ** (attempt - 1) + jitter;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

class LiveGeminiGateway implements GeminiGateway {
  private client: GoogleGenAI | null = null;

  isConfigured(): boolean {
    return Boolean(getServerEnv().geminiApiKey);
  }

  getModelName(): string {
    return getServerEnv().geminiModel || "gemini-2.5-flash";
  }

  private getClient(): GoogleGenAI {
    const apiKey = getServerEnv().geminiApiKey;
    if (!apiKey) {
      throw new ApiError(
        503,
        "GEMINI_NOT_CONFIGURED",
        "GEMINI_API_KEY is not configured in server environment variables."
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  async generateStructuredJson<T>(req: GeminiStructuredRequest): Promise<T> {
    const client = this.getClient();
    const model = req.model ?? this.getModelName();

    return withRetry(async () => {
      const response = await client.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: req.parts,
          },
        ],
        config: {
          systemInstruction: req.systemInstruction,
          temperature: req.temperature ?? 0.1,
          responseMimeType: "application/json",
          responseSchema: req.responseSchema,
        },
      });

      const rawText = response.text;
      if (!rawText) {
        throw new ApiError(
          502,
          "EMPTY_AI_RESPONSE",
          "Gemini returned an empty structured response."
        );
      }

      try {
        return JSON.parse(rawText) as T;
      } catch {
        throw new ApiError(
          502,
          "INVALID_AI_JSON",
          "Gemini response could not be parsed as valid JSON."
        );
      }
    });
  }
}

export const defaultGeminiGateway: GeminiGateway = new LiveGeminiGateway();
export { Type };
