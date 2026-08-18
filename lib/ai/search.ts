import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getEmbeddingProvider } from "./embeddings";
import { logError } from "@/lib/logger";
import type { SearchFilters } from "@/lib/knowledge/types";
import { createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// Retrieval cache
//
// Repeated identical retrieval requests (same query + filters) are served from
// cache so they do NOT re-embed or re-scan the corpus. The cached value holds
// the exact chunk set, so citations and source attribution are preserved. This
// is safe because chunks are immutable knowledge rows; only a re-ingestion can
// change them, after which a full cache clear can be issued (see clearRetrievalCache).
// ---------------------------------------------------------------------------
const RETRIEVAL_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RETRIEVAL_CACHE_LIMIT = 300;
const retrievalCache = new Map<string, { value: RetrieveResult; expiresAt: number }>();

/** Deterministic cache key derived from the query and the filter options. */
function retrievalCacheKey(query: string, options: RetrieveOptions): string {
  const { topK, ...filters } = options;
  const canonical = JSON.stringify({
    query,
    topK,
    filters: sortObject(filters),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

/** Stable JSON for filter objects regardless of key insertion order. */
function sortObject(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input).sort()) {
    const value = input[key];
    out[key] = Array.isArray(value) ? [...(value as unknown[])].sort() : value;
  }
  return out;
}

/** Clears the retrieval cache (exposed for admin/tests; call after re-ingestion). */
export function clearRetrievalCache(): void {
  retrievalCache.clear();
}

function getCachedRetrieval(key: string): RetrieveResult | undefined {
  const entry = retrievalCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    retrievalCache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCachedRetrieval(key: string, value: RetrieveResult): void {
  // Opportunistic expiry sweep keeps the map bounded.
  for (const k of retrievalCache.keys()) {
    if (Date.now() > (retrievalCache.get(k) as { expiresAt: number }).expiresAt) {
      retrievalCache.delete(k);
    }
  }
  retrievalCache.set(key, { value, expiresAt: Date.now() + RETRIEVAL_TTL_MS });
  if (retrievalCache.size > RETRIEVAL_CACHE_LIMIT) {
    const oldest = retrievalCache.keys().next().value;
    if (oldest !== undefined) retrievalCache.delete(oldest);
  }
}

/**
 * Search infrastructure for the RAG pipeline.
 *
 * Implements hybrid retrieval:
 *   1. Vector similarity search over chunk embeddings (cosine similarity).
 *   2. Keyword search as a fallback when embeddings are unavailable or the
 *      query embedding fails to generate.
 *
 * Phase 9 adds rich filtering:
 *   - category / categories
 *   - state
 *   - language
 *   - ministry
 *   - tags
 *   - published date range
 *
 * Every retrieval also records a SearchEvent for analytics.
 */

/** A single retrieved chunk with enough context for an LLM prompt. */
export interface RetrievedChunk {
  /** Chunk row id. */
  chunkId: string;
  /** Content of the chunk. */
  content: string;
  /** Position of the chunk in its source document. */
  chunkIndex: number;
  /** Source document title. */
  documentTitle: string;
  /** Source document category. */
  category: string;
  /** Source attribution (e.g. "Ministry of Agriculture"). */
  source: string;
  /** Filesystem path of the source markdown file (null when not tracked). */
  sourcePath: string | null;
  /** Canonical source URL (Phase 9 citation). */
  sourceUrl: string | null;
  /** Heading under which the chunk appears (Phase 9 citation). */
  heading: string | null;
  /** Heading hierarchy path (Phase 9). */
  headingPath: string[];
  /** True when the chunk contains table content. */
  hasTable: boolean;
  /** Relevance score from the retriever. */
  score: number;
}

/** Options controlling retrieval breadth. */
export interface RetrieveOptions extends SearchFilters {
  /** Maximum number of chunks to return. Defaults to 4. */
  topK?: number;
}

/** Result of a retrieval call. */
export interface RetrieveResult {
  chunks: RetrievedChunk[];
  /** True when the retriever used embeddings; false when keyword fallback. */
  usedEmbeddings: boolean;
  /** Retrieval latency in milliseconds. */
  latencyMs: number;
}

/**
 * Computes cosine similarity between two vectors.
 * Returns 0 when either vector is empty or lengths differ.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Builds the Prisma where clause from rich search filters. */
function buildDocumentWhere(filters: SearchFilters): Prisma.KnowledgeDocumentWhereInput {
  const where: Prisma.KnowledgeDocumentWhereInput = {};

  if (filters.category) {
    where.category = filters.category;
  } else if (filters.categories && filters.categories.length > 0) {
    where.category = { in: filters.categories };
  }

  if (filters.state) {
    where.state = filters.state;
  }

  if (filters.language) {
    where.language = filters.language;
  }

  if (filters.ministry) {
    where.ministry = filters.ministry;
  }

  if (filters.tags && filters.tags.length > 0) {
    where.tags = { hasSome: filters.tags };
  }

  if (filters.publishedAfter || filters.publishedBefore) {
    where.publishedAt = {};
    if (filters.publishedAfter) {
      where.publishedAt.gte = filters.publishedAfter;
    }
    if (filters.publishedBefore) {
      where.publishedAt.lte = filters.publishedBefore;
    }
  }

  return where;
}

/**
 * Performs vector similarity search over chunk embeddings.
 *
 * Fetches all chunks with non-null embeddings (optionally scoped by filters),
 * computes cosine similarity against the query embedding, and returns the
 * top-K most similar chunks sorted by score descending.
 */
export async function findChunksByVector(
  queryEmbedding: number[],
  options: RetrieveOptions = {},
  queryText?: string
): Promise<RetrievedChunk[]> {
  const { topK = 4 } = options;
  const documentWhere = buildDocumentWhere(options);

  // Narrow candidate set by optionally matching keyword terms from the query
  // when available. This reduces the number of rows pulled into memory and
  // speeds up cosine computations for large corpora.
  const terms = queryText
    ? queryText
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3)
    : [];

  const where: Prisma.KnowledgeChunkWhereInput = {
    embedding: { not: Prisma.DbNull },
    ...(Object.keys(documentWhere).length > 0 ? { document: documentWhere } : {}),
    ...(terms.length > 0
      ? {
          OR: terms.slice(0, 5).map((term) => ({ content: { contains: term, mode: "insensitive" as const } })),
        }
      : {}),
  };

  // Cap candidates to a reasonable size to avoid large memory and CPU cost.
  const CANDIDATE_LIMIT = 1000;

  const rows = await prisma.knowledgeChunk.findMany({
    where,
    select: {
      id: true,
      content: true,
      chunkIndex: true,
      heading: true,
      headingPath: true,
      hasTable: true,
      embedding: true,
      document: {
        select: {
          title: true,
          category: true,
          source: true,
          sourcePath: true,
          sourceUrl: true,
        },
      },
    },
    take: CANDIDATE_LIMIT,
    orderBy: { createdAt: "desc" },
  });

  const scored = rows
    .map((row) => {
      const embedding = row.embedding;
      const vector = Array.isArray(embedding) ? (embedding as number[]).filter((v) => typeof v === "number") : [];
      return { row, score: cosineSimilarity(queryEmbedding, vector) };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map(({ row, score }) => ({
    chunkId: row.id,
    content: row.content,
    chunkIndex: row.chunkIndex,
    documentTitle: row.document.title,
    category: row.document.category,
    source: row.document.source,
    sourcePath: row.document.sourcePath,
    sourceUrl: row.document.sourceUrl,
    heading: row.heading,
    headingPath: row.headingPath,
    hasTable: row.hasTable,
    score,
  }));
}

/**
 * Reads chunks by keyword search over content (fallback when embeddings are
 * unavailable). Matches chunks whose content contains any of the query terms.
 */
export async function findChunksByKeyword(
  query: string,
  options: RetrieveOptions = {}
): Promise<RetrievedChunk[]> {
  const { topK = 4 } = options;
  const documentWhere = buildDocumentWhere(options);

  // Extract meaningful terms (3+ chars, alphanumeric) from the query.
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length >= 3);

  const where: Prisma.KnowledgeChunkWhereInput = {
    ...(Object.keys(documentWhere).length > 0 ? { document: documentWhere } : {}),
    ...(terms.length > 0
      ? {
          OR: terms.map((term) => ({
            content: { contains: term, mode: "insensitive" as const },
          })),
        }
      : {}),
  };

  const rows = await prisma.knowledgeChunk.findMany({
    where,
    select: {
      id: true,
      content: true,
      chunkIndex: true,
      heading: true,
      headingPath: true,
      hasTable: true,
      document: {
        select: {
          title: true,
          category: true,
          source: true,
          sourcePath: true,
          sourceUrl: true,
        },
      },
    },
    take: topK,
    orderBy: { createdAt: "desc" },
  });

  return rows.map((row) => ({
    chunkId: row.id,
    content: row.content,
    chunkIndex: row.chunkIndex,
    documentTitle: row.document.title,
    category: row.document.category,
    source: row.document.source,
    sourcePath: row.document.sourcePath,
    sourceUrl: row.document.sourceUrl,
    heading: row.heading,
    headingPath: row.headingPath,
    hasTable: row.hasTable,
    score: 0,
  }));
}

/**
 * Retrieves the most relevant chunks for a query using hybrid search.
 *
 * 1. Generates a query embedding via the active provider.
 * 2. If the embedding is available, performs vector similarity search.
 * 3. Falls back to keyword search when the embedding is null or the vector
 *    search returns no results.
 * 4. Records a SearchEvent for analytics.
 */
export async function retrieveChunks(
  query: string,
  options: RetrieveOptions = {}
): Promise<RetrieveResult> {
  const started = performance.now();

  // Serve repeated identical retrievals from cache: this skips the embedding
  // call AND the corpus scan entirely, so citations/attribution are preserved
  // without spending additional Gemini or database work.
  const cacheKey = retrievalCacheKey(query, options);
  const cached = getCachedRetrieval(cacheKey);
  if (cached) {
    // Keep analytics events flowing so the SearchEvent series remains intact.
    await recordSearchEvent({
      query,
      filters: options,
      resultCount: cached.chunks.length,
      usedEmbeddings: cached.usedEmbeddings,
      latencyMs: cached.latencyMs,
      success: true,
    }).catch(() => undefined);
    return { chunks: cached.chunks, usedEmbeddings: cached.usedEmbeddings, latencyMs: 0 };
  }

  try {
    const provider = getEmbeddingProvider();
    const queryEmbedding = await provider.generateEmbedding(query);

    let chunks: RetrievedChunk[] = [];
    let usedEmbeddings = false;

    if (queryEmbedding) {
      chunks = await findChunksByVector(queryEmbedding, options, query);
      if (chunks.length > 0) {
        usedEmbeddings = true;
      }
    }

    if (chunks.length === 0) {
      chunks = await findChunksByKeyword(query, options);
    }

    const latencyMs = Math.round(performance.now() - started);

    // Record analytics event (non-fatal on failure).
    await recordSearchEvent({
      query,
      filters: options,
      resultCount: chunks.length,
      usedEmbeddings,
      latencyMs,
      success: true,
    }).catch(() => undefined);

    const result: RetrieveResult = { chunks, usedEmbeddings, latencyMs };
    setCachedRetrieval(cacheKey, result);
    return result;
  } catch (error) {
    logError("Knowledge search failed", {
      query,
      error: error instanceof Error ? error.message : String(error),
    });

    const latencyMs = Math.round(performance.now() - started);
    await recordSearchEvent({
      query,
      filters: options,
      resultCount: 0,
      usedEmbeddings: false,
      latencyMs,
      success: false,
    }).catch(() => undefined);

    return { chunks: [], usedEmbeddings: false, latencyMs };
  }
}

/** Records a search event for analytics (Phase 9). */
async function recordSearchEvent(input: {
  query: string;
  filters: SearchFilters;
  resultCount: number;
  usedEmbeddings: boolean;
  latencyMs: number;
  success: boolean;
}): Promise<void> {
  await prisma.searchEvent.create({
    data: {
      query: input.query.slice(0, 500),
      filters: input.filters as Prisma.InputJsonValue,
      resultCount: input.resultCount,
      usedEmbeddings: input.usedEmbeddings,
      latencyMs: input.latencyMs,
      success: input.success,
    },
  });
}

/** Formats retrieved chunks into a compact prompt-ready text block with citations. */
export function formatRetrievedChunks(chunks: RetrievedChunk[]): string {
  return chunks
    .map((chunk, index) => {
      const citation = [
        `[${index + 1}] Source: ${chunk.source} | ${chunk.documentTitle} (${chunk.category})`,
        chunk.heading ? `Heading: ${chunk.heading}` : null,
        chunk.sourceUrl ? `URL: ${chunk.sourceUrl}` : null,
        `Chunk #${chunk.chunkIndex}`,
        `Confidence: ${(chunk.score * 100).toFixed(1)}%`,
      ]
        .filter(Boolean)
        .join("\n");
      return `${citation}\n${chunk.content}`;
    })
    .join("\n\n---\n\n");
}