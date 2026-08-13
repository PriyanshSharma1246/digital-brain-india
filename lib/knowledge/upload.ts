import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { logError, logEvent } from "@/lib/logger";
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeContentType,
  type KnowledgeCategory,
} from "./types";
import { validateUploadFile, type UploadCandidateShape } from "./uploadValidation";
import { saveUploadedFile } from "./storage";

/**
 * Phase 14.1 — Production knowledge upload service.
 *
 * Queues uploaded documents for later ingestion WITHOUT processing them yet:
 *   1. validate each file (type + size),
 *   2. persist the file into the existing on-disk storage solution,
 *   3. store document metadata in PostgreSQL (KnowledgeDocument),
 *   4. create a queued IngestionJob (`type: "upload"`) so a downstream
 *      processor can later chunk + embed the documents.
 *
 * The chunking/embedding pipeline (lib/knowledge/ingest.ts) is intentionally
 * NOT invoked here — that is deferred to the queue processor (future phase).
 */

/** Structural shape of an uploaded file (compatible with DOM `File`). */
export interface UploadCandidate extends UploadCandidateShape {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type QueueUploadItemStatus = "queued" | "rejected" | "failed";

export interface QueueUploadItemResult {
  fileName: string;
  status: QueueUploadItemStatus;
  contentType?: KnowledgeContentType;
  reason?: string;
}

export interface QueueUploadResult {
  /** Id of the queued `IngestionJob` (null when nothing could be queued). */
  jobId: string | null;
  /** Number of files accepted and queued for processing. */
  uploaded: number;
  /** Number of documents recorded in the queued job. */
  queued: number;
  rejected: { fileName: string; reason: string }[];
  results: QueueUploadItemResult[];
}

export interface QueueUploadInput {
  files: UploadCandidate[];
  category: string;
  userId: string;
  source?: string;
}

/** Maps a user-supplied category to a known category, defaulting to "governance". */
export function normalizeCategory(value: string | undefined): KnowledgeCategory {
  const normalized = (value ?? "").trim().toLowerCase().replace(/\s+/g, "-");
  if (KNOWLEDGE_CATEGORIES.includes(normalized as KnowledgeCategory)) {
    return normalized as KnowledgeCategory;
  }
  return "governance";
}

/** Derives a display title from a file name (mirrors the corpus parser). */
function titleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, "") // strip extension
    .replace(/[-_]+/g, " ")
    .trim();
}

/** Validates, persists and queues a batch of uploaded documents. */
export async function queueUploadedDocuments(input: QueueUploadInput): Promise<QueueUploadResult> {
  const { files, category, userId } = input;
  const source = input.source ?? "User upload";
  const rejected: QueueUploadResult["rejected"] = [];
  const results: QueueUploadItemResult[] = [];

  const documents: Array<{
    fileName: string;
    contentType: KnowledgeContentType;
    title: string;
    checksum: string;
    storedPath: string;
  }> = [];

  for (const file of files) {
    const validation = validateUploadFile(file);
    if (!validation.ok) {
      rejected.push({ fileName: file.name, reason: validation.reason });
      results.push({ fileName: file.name, status: "rejected", reason: validation.reason });
      continue;
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(await file.arrayBuffer());
    } catch (error) {
      results.push({ fileName: file.name, status: "failed", reason: "Unable to read file contents" });
      logError("Knowledge upload: failed to read file", {
        fileName: file.name,
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
      continue;
    }

    let storedPath: string;
    try {
      storedPath = await saveUploadedFile({
        fileName: file.name,
        data: new Uint8Array(buffer),
        category,
      });
    } catch (error) {
      const reason = "Unable to store the file in the knowledge archive";
      rejected.push({ fileName: file.name, reason });
      results.push({ fileName: file.name, status: "failed", reason });
      logError("Knowledge upload: failed to persist file", {
        fileName: file.name,
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
      continue;
    }

    const checksum = createHash("sha256").update(buffer).digest("hex");
    documents.push({
      fileName: file.name,
      contentType: validation.contentType,
      title: titleFromFileName(file.name),
      checksum,
      storedPath,
    });
    results.push({ fileName: file.name, status: "queued", contentType: validation.contentType });
  }

  const normalizedCategory = normalizeCategory(category);
  const jobId =
    documents.length > 0
      ? await createQueuedUploadJob({
          documents,
          category: normalizedCategory,
          source,
          userId,
        })
      : null;

  logEvent("info", "Knowledge upload queued for processing", {
    userId,
    jobId,
    uploaded: documents.length,
    rejected: rejected.length,
    category: normalizedCategory,
    source,
  });

  return {
    jobId,
    uploaded: documents.length,
    queued: documents.length,
    rejected,
    results,
  };
}

/**
 * Creates metadata rows for each document and a single queued `IngestionJob`
 * linking to them — atomically in one transaction.
 */
async function createQueuedUploadJob(params: {
  documents: Array<{
    fileName: string;
    contentType: KnowledgeContentType;
    title: string;
    checksum: string;
    storedPath: string;
  }>;
  category: KnowledgeCategory;
  source: string;
  userId: string;
}): Promise<string> {
  const { documents, category, source, userId } = params;

  return prisma.$transaction(async (tx) => {
    const createdDocuments = await Promise.all(
      documents.map((document) =>
        tx.knowledgeDocument.create({
          data: {
            title: document.title,
            description: null,
            category,
            language: "en",
            source,
            contentType: document.contentType,
            sourcePath: document.storedPath,
            checksum: document.checksum,
            contentHash: document.checksum,
            content: "",
            tags: [category],
            ingestedAt: new Date(),
          },
          select: { id: true, title: true },
        })
      )
    );

    const job = await tx.ingestionJob.create({
      data: {
        type: "upload",
        status: "queued",
        totalItems: createdDocuments.length,
        documents: {
          create: createdDocuments.map((document) => ({
            documentId: document.id,
            status: "pending",
          })),
        },
      },
      select: { id: true },
    });

    logEvent("info", "Upload ingestion job created", {
      jobId: job.id,
      documents: createdDocuments.length,
      userId,
    });

    return job.id;
  });
}