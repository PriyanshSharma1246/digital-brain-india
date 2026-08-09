import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";

/**
 * Shared LLM provider used by the multi-agent orchestration layer.
 *
 * Reuses the existing provider SDKs already installed (@google/genai and
 * openai) and the same environment keys (GEMINI_API_KEY / OPENAI_API_KEY) —
 * it does NOT stand up a separate provider. It is defensive: any provider
 * failure returns a handle-able fallback text instead of throwing, so scripted
 * orchestration can degrade gracefully.
 */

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

function fallback(prompt: string, provider: "gemini" | "openai"): LLMResult {
  const snippet = prompt.length > 200 ? `${prompt.slice(0, 200)}…` : prompt;
  return {
    text: `[${provider}] AI provider unavailable. Objective: ${snippet}`,
    provider: "fallback",
  };
}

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

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallback(prompt, "gemini");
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
    return {
      text: response.text ?? "",
      provider: "gemini",
      tokensUsed: response.usageMetadata?.totalTokenCount ?? undefined,
    };
  } catch {
    return fallback(prompt, "gemini");
  }
}
