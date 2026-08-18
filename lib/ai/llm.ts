import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";

/** Configuration validation utilities */
export function parseEnvNumber(name: string, defaultValue: number, min = 0): number {
  const raw = process.env[name];
  if (!raw) return defaultValue;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < min) {
    throw new Error(`Invalid environment variable ${name}: expected number >= ${min}, got "${raw}"`);
  }
  return parsed;
}

/** Get the Pacific timezone day key for a timestamp using IANA timezone "America/Los_Angeles" */
export function getPacificDayKey(timestamp: number): string {
  // Use Intl.DateTimeFormat with the IANA timezone name for accurate Pacific time handling
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  // Format the timestamp using the Pacific timezone
  const parts = formatter.formatToParts(new Date(timestamp));
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  
  return `${year}-${month}-${day}`; // YYYY-MM-DD format for Pacific time
}

/** Quota tracker with clock injection support and Pacific timezone boundary */
export interface QuotaTrackerDependencies {
  now: () => number;
  getDayKey: (timestamp: number) => string;
}

export interface QuotaTracker {
  canMakeRequest(): boolean;
  recordRequest(): void;
  recordFailedRequest(): void;
  getStats(): { dailyUsed: number; minuteUsed: number; dailyLimit: number; rpmLimit: number };
}

/** Creates a quota tracker with injected dependencies for testability */
export function createQuotaTracker(deps: QuotaTrackerDependencies, dailyLimit: number, rpmLimit: number): QuotaTracker {
  const state = {
    dailyCount: 0,
    lastDayKey: null as string | null,
    minuteTimestamps: [] as number[],
  };

  function getCurrentDayKey(): string {
    return deps.getDayKey(deps.now());
  }

  function resetIfNewDay(): void {
    const currentDayKey = getCurrentDayKey();
    if (state.lastDayKey !== currentDayKey) {
      state.dailyCount = 0;
      state.lastDayKey = currentDayKey;
      // Clear minute timestamps for the new day
      const now = deps.now();
      state.minuteTimestamps = state.minuteTimestamps.filter((ts) => {
        const dayKey = deps.getDayKey(ts);
        return dayKey === currentDayKey;
      });
    }
  }

  function canMakeRequest(): boolean {
    resetIfNewDay();

    // Check daily budget first
    if (state.dailyCount >= dailyLimit) {
      return false; // circuit breaker tripped
    }

    // Check per-minute RPM limit (sliding window within same day only)
    const now = deps.now();
    const currentDayKey = getCurrentDayKey();
    
    // Remove timestamps older than 60 seconds AND from different days
    while (state.minuteTimestamps.length > 0) {
      const oldest = state.minuteTimestamps[0];
      const oldestDayKey = deps.getDayKey(oldest);
      
      if (now - oldest > 60_000 || oldestDayKey !== currentDayKey) {
        state.minuteTimestamps.shift();
      } else {
        break;
      }
    }

    if (state.minuteTimestamps.length >= rpmLimit) {
      return false; // RPM limit would be exceeded
    }

    // Record this request timestamp
    state.minuteTimestamps.push(now);
    state.dailyCount += 1;

    return true;
  }

  function recordRequest(): void {
    // Called after successful API call to count against quota
    // This ensures concurrent requests cannot both pass canMakeRequest() and both be counted
    // The count already happened in canMakeRequest(), so this is primarily for safety
    // and consistency in case the logic ever changes
  }

  function recordFailedRequest(): void {
    // For safety, we still count failed requests against the quota
    // This ensures quota protection even when APIs fail
    resetIfNewDay();
    state.dailyCount += 1;
    state.minuteTimestamps.push(deps.now());
  }

  return {
    canMakeRequest,
    recordRequest,
    recordFailedRequest,
    getStats: () => ({
      dailyUsed: state.dailyCount,
      minuteUsed: state.minuteTimestamps.length,
      dailyLimit,
      rpmLimit,
    }),
  };
}

/** Default dependencies using standard Date.now() and Pacific timezone */
const defaultDeps: QuotaTrackerDependencies = {
  now: () => Date.now(),
  getDayKey: getPacificDayKey,
};

/** Development configuration with validation */
let quotaTracker: QuotaTracker;

try {
  const dailyBudget = parseEnvNumber("GEMINI_DAILY_BUDGET", 15, 1);
  const rpmLimit = parseEnvNumber("GEMINI_RPM_LIMIT", 5, 1);
  quotaTracker = createQuotaTracker(defaultDeps, dailyBudget, rpmLimit);
} catch (error) {
  // If configuration is invalid, create a tracker that always returns fallback
  quotaTracker = {
    canMakeRequest: () => false,
    recordRequest: () => {},
    recordFailedRequest: () => {},
    getStats: () => ({ dailyUsed: 0, minuteUsed: 0, dailyLimit: 0, rpmLimit: 0 }),
  };
  console.error("Invalid Gemini quota configuration:", error);
}
// ---------------------------------------------------------------------------
// Shared quota-guard API for callers that invoke Gemini directly
// (chat route streaming, workflow LLM handlers, etc.).
//
// Contract:
//   reserveGeminiCall() -> true  : one quota slot is reserved AND the caller
//                                  is expected to make exactly one outbound
//                                  Gemini request.
//   reserveGeminiCall() -> false : no slot reserved; caller MUST NOT call
//                                  the Gemini API and should serve a fallback.
//   recordGeminiCallSuccess/Failure: released after the attempt completes so
//                                  failed attempts are still counted as safety.
//
// These helpers do not log prompts or API keys — only route/model/reason and
// the current counters (per the logging policy).
// ---------------------------------------------------------------------------

const MAX_LOG_REASON_LENGTH = 120;

/** True when a Gemini outbound attempt may proceed. Records the reservation. */
export function reserveGeminiCall(route = "unknown"): boolean {
  const allowed = quotaTracker.canMakeRequest();
  if (!allowed) {
    // `route` is a static label, never user content.
    console.warn(
      `[GeminiQuota] blocked route=${route} usage=${quotaTracker.getStats().dailyUsed}/${quotaTracker.getStats().dailyLimit}`
    );
  }
  return allowed;
}

/** Called after a successful outbound Gemini response completes. */
export function recordGeminiCallSuccess(route = "unknown", model?: string): void {
  quotaTracker.recordRequest();
  const stats = quotaTracker.getStats();
  // Do NOT log the prompt or API key here.
  console.info(
    `[GeminiQuota] ok route=${route}${model ? ` model=${model}` : ""} used=${stats.dailyUsed}/${stats.dailyLimit}`
  );
}

/** Called after an outbound Gemini attempt fails (4xx/5xx/timeout/stream error). */
export function recordGeminiCallFailure(route = "unknown", reason = "error"): void {
  quotaTracker.recordFailedRequest();
  const stats = quotaTracker.getStats();
  const truncated = reason.length > MAX_LOG_REASON_LENGTH ? `${reason.slice(0, MAX_LOG_REASON_LENGTH)}…` : reason;
  console.warn(
    `[GeminiQuota] fail=${truncated} route=${route} used=${stats.dailyUsed}/${stats.dailyLimit} rpm=${stats.minuteUsed}/${stats.rpmLimit}`
  );
}

/** Current in-memory usage snapshot (process-local). */
export function getGeminiQuotaStats(): {
  dailyUsed: number;
  minuteUsed: number;
  dailyLimit: number;
  rpmLimit: number;
} {
  const stats = quotaTracker.getStats();
  return {
    dailyUsed: stats.dailyUsed,
    minuteUsed: stats.minuteUsed,
    dailyLimit: stats.dailyLimit,
    rpmLimit: stats.rpmLimit,
  };
}

/** Friendly fallback message shown when the local Gemini budget is exhausted. */
export const GEMINI_QUOTA_FALLBACK_MESSAGE =
  "I'm currently unable to reach the AI service because the request limit for today has been reached. " +
  "This limit resets daily at midnight Pacific Time. Please try again later, or ask me a fresh question tomorrow. " +
  "In the meantime, you can review the sources retrieved below.";

export type LLMProvider = "auto" | "gemini" | "openai";

export interface LLMOptions {
  /** Force a provider. Default "auto" prefers whatever key is configured. */
  provider?: LLMProvider;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

export interface LLMResult {
  text: string;
  provider: "gemini" | "openai" | "fallback";
  tokensUsed?: number;
}

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.0-flash";

const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_TEMPERATURE = 0.7;
const DEFAULT_MAX_TOKENS = 2048;

/** Fallback result when Gemini quota/circuit breaker is tripped or API fails. */
export function fallback(prompt: string, provider: "gemini" | "openai"): LLMResult {
  const snippet = prompt.length > 200 ? `${prompt.slice(0, 200)}…` : prompt;
  return {
    text: `[${provider}] AI provider unavailable or quota exceeded. Objective: ${snippet}`,
    provider: "fallback",
  };
}

/**
 * User-friendly fallback when all provider calls fail (should be rare).
 */
function getFinalFallback(prompt: string): LLMResult {
  // Very minimal, non-AI response that helps users understand the system is operational.
  const snippet = prompt.length > 100 ? `${prompt.slice(0, 100)}…` : prompt;
  return {
    text: `I apologize, but the AI service is currently unavailable. Your query was: ${snippet}\n\nPlease try again later or rephrase your question. If the problem persists, you may want to retry after some time.\n\n(Note: The system is protecting API quotas and may be temporarily overloaded.)`,
    provider: "fallback",
  };
}

/** Resolve which provider to use based on options and environment. */
function resolveProvider(opts: LLMOptions): "gemini" | "openai" {
  if (opts.provider === "gemini" || opts.provider === "openai") return opts.provider;
  // Auto: prefer OpenAI when only OpenAI is configured, otherwise Gemini.
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  return hasOpenAI && !hasGemini ? "openai" : "gemini";
}

/** Sends a single prompt + system instruction to the chosen LLM. Never throws. */
export async function callLLM(prompt: string, opts: LLMOptions = {}): Promise<LLMResult> {
  const provider = resolveProvider(opts);
  const temperature = opts.temperature ?? DEFAULT_TEMPERATURE;
  const maxTokens = opts.maxTokens ?? DEFAULT_MAX_TOKENS;
  const systemPrompt = opts.systemPrompt?.trim() ? opts.systemPrompt.trim() : undefined;

  // --- OpenAI path (no quota tracking needed for this fix) ---
  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return fallback(prompt, "openai");
    try {
      const client = new OpenAI({ apiKey });
      const completion = await client.chat.completions.create({
        model: opts.model ?? DEFAULT_OPENAI_MODEL,
        messages: [
          ...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []),
          { role: "user" as const, content: prompt },
        ],
        temperature,
        max_tokens: maxTokens,
      });
      return {
        text: completion.choices?.[0]?.message?.content ?? "",
        provider: "openai",
        tokensUsed: completion.usage?.total_tokens ?? undefined,
      };
    } catch {
      return fallback(prompt, "openai");
    }
  }

  // --- Gemini path (with quota/circuit breaker guard) ---
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallback(prompt, "gemini");

  // Reserve quota before attempting API call (atomic operation)
  if (provider === "gemini" && !reserveGeminiCall("llm")) {
    // Daily budget exhausted or RPM limit reached - return fallback
    return fallback(prompt, "gemini");
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: opts.model ?? DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        temperature,
        maxOutputTokens: maxTokens,
        ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
      },
    });
    // Record successful API call (centralized accounting + logging)
    recordGeminiCallSuccess("llm");
    return {
      text: response.text ?? "",
      provider: "gemini",
      tokensUsed: response.usageMetadata?.totalTokenCount ?? undefined,
    };
  } catch (error) {
    // Record failed API call (network errors, 4xx, 5xx, timeouts)
    recordGeminiCallFailure("llm", error instanceof Error ? error.message : String(error));
    return fallback(prompt, "gemini");
  }
}


