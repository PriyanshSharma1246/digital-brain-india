import { GoogleGenAI } from "@google/genai";
import type { EmbeddingVector } from "@/lib/knowledge/types";
import { logError, logEvent } from "@/lib/logger";
import { createHash } from "node:crypto";

/**
 * Embedding provider contract.
 *
 * The RAG pipeline depends on this interface (Dependency Inversion) so the
 * concrete provider (e.g. Gemini embeddings) can be swapped in later without
 * changing the ingestion/search code. Until then, NullEmbeddingProvider is
 * used and every embedding is stored as `null`.
 */
export interface EmbeddingProvider {
  /** Provider identifier used in logs, e.g. "gemini-text-embedding-004". */
  readonly name: string;
  /** Dimensionality of produced vectors (0 when the provider is a stub). */
  readonly dimensions: number;
  /**
   * Whether the provider is ready to produce embeddings.
   * Returns false when the API key is missing or the provider is a stub.
   */
  isAvailable(): boolean;
  /**
   * Produces the embedding vector for a piece of text.
   * Returns null when embeddings are not available yet.
   */
  generateEmbedding(text: string): Promise<EmbeddingVector>;
  /**
   * Produces embeddings for multiple texts in a single batch call.
   * Returns an array with null entries for texts that failed.
   */
  embedBatch(texts: string[]): Promise<EmbeddingVector[]>;
}

/**
 * Placeholder provider that emits `null` embeddings.
 *
 * Kept in place until the real embedding backend is wired up. The interface
 * stays stable so swapping implementations is a one-line factory change.
 */
export class NullEmbeddingProvider implements EmbeddingProvider {
  readonly name = "null";
  readonly dimensions = 0;

  isAvailable(): boolean {
    return false;
  }

  async generateEmbedding(_text: string): Promise<EmbeddingVector> {
    void _text;
    return null;
  }

  async embedBatch(texts: string[]): Promise<EmbeddingVector[]> {
    return texts.map(() => null);
  }
}
/**
 * Deterministic SHA-256 hash for embedding cache keys.
 * Hashing avoids storing large prompt text as a map key and avoids leaking
 * the embedding source text if the map were ever serialized.
 */
function hashText(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

// Embedding cache: identical retrieval queries must not re-embed (and thereby
// consume additional Gemini requests). Process-local; bounded.
const EMBEDDING_CACHE_LIMIT = 10_000;
const embeddingCache = new Map<string, number[]>();

function cacheEmbedding(text: string, values: number[]): void {
  embeddingCache.set(hashText(text), values);
  if (embeddingCache.size > EMBEDDING_CACHE_LIMIT) {
    // LRU-ish eviction: delete the oldest inserted key.
    const oldest = embeddingCache.keys().next().value;
    if (oldest !== undefined) embeddingCache.delete(oldest);
  }
}

function cachedEmbedding(text: string): number[] | undefined {
  return embeddingCache.get(hashText(text));
}

/**
 * Google Gemini embedding provider.
 *
 * Uses the `text-embedding-004` model via the @google/genai SDK. The model
 * produces 768-dimensional vectors by default. Falls back to `null` when the
 * API key is missing or the API call fails.
 */
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini-text-embedding-004";
  readonly dimensions = 768;

  private readonly ai: GoogleGenAI | null;

  constructor(apiKey?: string) {
    this.ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
  }

  isAvailable(): boolean {
    return this.ai !== null;
  }

  async generateEmbedding(text: string): Promise<EmbeddingVector> {
    if (!this.ai) return null;

    // Serve repeated identical queries from cache — avoids a redundant
    // Gemini embedding request (per the retrieval-caching requirement).
    const cached = cachedEmbedding(text);
    if (cached) return cached;

    try {
      const response = await this.ai.models.embedContent({
        model: "text-embedding-004",
        contents: [{ text }],
      });
      const values = response.embeddings?.[0]?.values;
      if (values && values.length > 0) {
        cacheEmbedding(text, values);
        return values;
      }
      return null;
    } catch (error) {
      logError("Gemini embedding generation failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async embedBatch(texts: string[]): Promise<EmbeddingVector[]> {
    if (!this.ai) return texts.map(() => null);

    const results: EmbeddingVector[] = [];
    // Memoize results already in the cache and embed only the uncached texts.
    const toEmbed: { index: number; text: string }[] = [];
    texts.forEach((text, index) => {
      const cached = cachedEmbedding(text);
      if (cached) {
        results[index] = cached;
      } else {
        toEmbed.push({ index, text });
      }
    });

    // Process in small batches to stay within API limits. Returns aligned
    // results for the uncached subset; the caller's array is filled in-place.
    const BATCH_SIZE = 10;
    for (let i = 0; i < toEmbed.length; i += BATCH_SIZE) {
      const batch = toEmbed.slice(i, i + BATCH_SIZE);
      try {
        const response = await this.ai.models.embedContent({
          model: "text-embedding-004",
          contents: batch.map((item) => ({ text: item.text })),
        });
        const embeddings = response.embeddings ?? [];
        batch.forEach((item, j) => {
          const values = embeddings[j]?.values;
          if (values && values.length > 0) {
            cacheEmbedding(item.text, values);
            results[item.index] = values;
          } else {
            results[item.index] = null;
          }
        });
      } catch (error) {
        logError("Gemini batch embedding failed", {
          batchStart: i,
          batchSize: batch.length,
          error: error instanceof Error ? error.message : String(error),
        });
        // Push nulls for the failed batch so the caller can still proceed.
        for (const item of batch) {
          results[item.index] = null;
        }
      }
    }
    return results;
  }
}

let provider: EmbeddingProvider | null = null;

/**
 * Returns the active embedding provider (singleton).
 *
 * Uses Gemini when GEMINI_API_KEY is present, otherwise falls back to the
 * null provider (keyword-only search).
 */
export function getEmbeddingProvider(): EmbeddingProvider {
  if (!provider) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      provider = new GeminiEmbeddingProvider(apiKey);
      logEvent("info", "Embedding provider initialized", {
        provider: provider.name,
        dimensions: provider.dimensions,
      });
    } else {
      provider = new NullEmbeddingProvider();
      logEvent("warn", "Embedding provider unavailable — using keyword search fallback");
    }
  }
  return provider;
}

/** Convenience wrapper used by the ingestion/search pipeline. */
export async function embedText(text: string): Promise<EmbeddingVector> {
  return getEmbeddingProvider().generateEmbedding(text);
}

/** Convenience wrapper for batch embedding used by the ingestion pipeline. */
export async function embedTexts(texts: string[]): Promise<EmbeddingVector[]> {
  return getEmbeddingProvider().embedBatch(texts);
}