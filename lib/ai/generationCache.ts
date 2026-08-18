/**
 * In-memory generation cache with TTL and a hard entry cap.
 *
 * Used to avoid redundant Gemini generation calls for repeated identical
 * requests (same user + conversation + final grounded prompt + model). The
 * prompt already embeds conversation history and retrieved chunks, so two
 * identical cache keys are safe to reuse for the SAME user — keys MUST include
 * the userId to prevent cross-user leakage of private responses.
 *
 * Production note: this is process-local. Multi-instance deployments share the
 * quota tracker's limitation (see lib/ai/llm.ts) and would need a shared cache
 * (Redis) if cross-instance dedup is required.
 */
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ENTRIES = 200;

/** Simple in-memory TTL cache (Map preserves insertion order for LRU eviction). */
class GenerationCache {
  private store = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
    // Evict expired entries opportunistically, then enforce the cap (LRU: delete oldest).
    if (key.length > 512) return; // sanity guard on key size
    for (const k of this.store.keys()) {
      if (Date.now() > (this.store.get(k) as CacheEntry<unknown>).expiresAt) {
        this.store.delete(k);
      }
    }
    this.store.delete(key); // update insertion order
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    if (this.store.size > MAX_ENTRIES) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
  }

  /** Removes all entries (used in tests and on full reset). */
  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/** Default cache instance for generated chat replies. */
export const generationCache = new GenerationCache();

/** Default cache instance for raw prompt-shaped payloads (rarely needed). */
export const promptCache = new GenerationCache();

/** Builds a namespaced cache key from stable, non-secret inputs. */
export function buildCacheKey(...parts: Array<string | number>): string {
  return parts.join("::");
}