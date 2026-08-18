/**
 * Regression tests for lib/knowledge/ingest.ts.
 *
 * These exercise the REAL `ingestParsedDocument` (its dedupe logic is NOT
 * mocked) so we can prove the Phase 14.5 upload-queue behaviour:
 *
 *   - A document pre-created by the upload queue (matching checksum but empty
 *     `content`) MUST be WRITTEN (filled with content + chunks + version),
 *     never "skipped".
 *   - A genuinely unchanged document (matching checksum AND real content) must
 *     still be "skipped" so idempotent corpus re-ingestion keeps working.
 *
 * The splitter is pure, so it runs for real. Everything else that touches
 * external boundaries (Prisma DB, embeddings provider, logger) is mocked.
 */

jest.mock("@/lib/prisma", () => ({
  prisma: {
    knowledgeDocument: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(async (fn: (tx: MockPrismaTx) => unknown) => fn(mockPrismaTx)),
  },
}));

jest.mock("@/lib/ai/embeddings", () => ({
  getEmbeddingProvider: jest.fn(() => ({ isAvailable: jest.fn(() => false) })),
}));

jest.mock("@/lib/logger", () => ({
  logEvent: jest.fn(),
  logError: jest.fn(),
}));

import { getEmbeddingProvider } from "@/lib/ai/embeddings";
import { prisma } from "@/lib/prisma";
import { ingestParsedDocument, hashContent } from "../ingest";
import type { ParsedDocument } from "../types";

/** Transaction-client surface used by createDocument / replaceDocument. */
type MockPrismaTx = {
  knowledgeDocument: { create: jest.Mock; update: jest.Mock };
  knowledgeChunk: { deleteMany: jest.Mock; createMany: jest.Mock };
  documentVersion: { create: jest.Mock };
};

const mockPrismaTx: MockPrismaTx = {
  knowledgeDocument: {
    create: jest.fn().mockResolvedValue({ id: "doc-1" }),
    update: jest.fn().mockResolvedValue({}),
  },
  knowledgeChunk: {
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    createMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
  documentVersion: {
    create: jest.fn().mockResolvedValue({}),
  },
};

const mockedPrisma = prisma as unknown as {
  knowledgeDocument: { findUnique: jest.Mock };
  $transaction: jest.Mock;
};

const rawContent = "# Kisan Credit Card\n\nEligibility and application steps for farmers.";
const checksum = hashContent(rawContent);

const parsed: ParsedDocument = {
  path: "C:\\knowledge\\uploads\\governance\\123-test.md",
  fileName: "123-test.md",
  rawContent,
  metadata: {
    title: "Kisan Credit Card",
    category: "governance",
    language: "en",
    source: "User upload",
    tags: ["governance"],
  },
  content: rawContent,
  contentType: "markdown",
};

describe("ingestParsedDocument — upload-queue stub handling", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("writes (does not skip) an existing doc with matching checksum but empty content", async () => {
    // Simulates a doc pre-created by queueUploadedDocuments: real checksum,
    // content is still "".
    mockedPrisma.knowledgeDocument.findUnique.mockResolvedValue({
      id: "doc-1",
      checksum,
      contentHash: checksum,
      content: "",
    });

    const outcome = await ingestParsedDocument(parsed);

    // The queue processor needs the stub to actually get indexed.
    expect(outcome).toBe("updated");
    expect(getEmbeddingProvider).toHaveBeenCalled();
    expect(mockPrismaTx.knowledgeDocument.update).toHaveBeenCalledTimes(1);
    expect(mockPrismaTx.knowledgeChunk.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockPrismaTx.knowledgeChunk.createMany).toHaveBeenCalledTimes(1);
    expect(mockPrismaTx.documentVersion.create).toHaveBeenCalledTimes(1);

    // The updated row must carry the real (non-empty) content.
    const updateCall = mockPrismaTx.knowledgeDocument.update.mock.calls[0][0] as {
      data: { content: string };
    };
    expect(updateCall.data.content).toBe(rawContent);

    // And the chunk rows must contain the parsed content.
    const createManyCall = mockPrismaTx.knowledgeChunk.createMany.mock.calls[0][0] as {
      data: { content: string }[];
    };
    expect(createManyCall.data.length).toBeGreaterThan(0);
    expect(createManyCall.data.some((chunk) => chunk.content.length > 0)).toBe(true);
  });

  it("still skips an existing doc with matching checksum and real content", async () => {
    // A normal, already-indexed corpus file: matching checksum + non-empty
    // content. Idempotent re-ingestion must skip it.
    mockedPrisma.knowledgeDocument.findUnique.mockResolvedValue({
      id: "doc-1",
      checksum,
      contentHash: checksum,
      content: rawContent,
    });

    const outcome = await ingestParsedDocument(parsed);

    expect(outcome).toBe("skipped");
    expect(mockPrismaTx.knowledgeDocument.update).not.toHaveBeenCalled();
    expect(mockPrismaTx.knowledgeChunk.createMany).not.toHaveBeenCalled();
    expect(mockPrismaTx.documentVersion.create).not.toHaveBeenCalled();
  });

  it("replaces a document when the content changed (different checksum)", async () => {
    mockedPrisma.knowledgeDocument.findUnique.mockResolvedValue({
      id: "doc-1",
      checksum: hashContent("# older version"),
      contentHash: hashContent("# older version"),
      content: "# older version",
    });

    const outcome = await ingestParsedDocument(parsed);

    expect(outcome).toBe("updated");
    expect(mockPrismaTx.knowledgeDocument.update).toHaveBeenCalledTimes(1);
    expect(mockPrismaTx.documentVersion.create).toHaveBeenCalledTimes(1);
  });
});