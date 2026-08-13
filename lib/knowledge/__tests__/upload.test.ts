/**
 * Tests for the Phase 14.1 production upload service (lib/knowledge/upload.ts).
 *
 * Verifies that queueUploadedDocuments:
 *   - validates each file (rejecting unsupported types / oversized files),
 *   - persists valid files to the storage backend,
 *   - creates KnowledgeDocument metadata rows,
 *   - creates a single queued "upload" IngestionJob linking the documents,
 *   - does NOT invoke the chunking/embedding pipeline (deferred processing).
 */

jest.mock("@/lib/prisma", () => ({
  prisma: { $transaction: jest.fn() },
}));
jest.mock("../storage", () => ({
  saveUploadedFile: jest.fn(),
}));
jest.mock("@/lib/logger", () => ({
  logEvent: jest.fn(),
  logError: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { saveUploadedFile } from "../storage";
import { queueUploadedDocuments, normalizeCategory, type UploadCandidate } from "../upload";
import { MAX_UPLOAD_SIZE_BYTES } from "../uploadValidation";

const mockedPrisma = prisma as unknown as { $transaction: jest.Mock };
const mockedSave = saveUploadedFile as jest.MockedFunction<typeof saveUploadedFile>;

type MockTx = {
  knowledgeDocument: { create: jest.Mock };
  ingestionJob: { create: jest.Mock };
};

/** Exposes the tx object the last $transaction invocation used. */
let capturedTx: MockTx | null = null;

function makeFile(name: string, size = 100, type = ""): UploadCandidate {
  return {
    name,
    size,
    type,
    arrayBuffer: jest.fn().mockResolvedValue(Buffer.from(`content:${name}`).buffer),
  };
}

function mockTransaction() {
  let counter = 0;
  mockedPrisma.$transaction.mockImplementation(async (fn: (tx: MockTx) => Promise<unknown>) => {
    const tx: MockTx = {
      knowledgeDocument: {
        create: jest.fn(async (args: { data: { title: string } }) => {
          counter += 1;
          return { id: `doc-${counter}`, title: args.data.title };
        }),
      },
      ingestionJob: {
        create: jest.fn(async () => ({ id: "job-1" })),
      },
    };
    capturedTx = tx;
    return fn(tx);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  capturedTx = null;
  mockedSave.mockImplementation(async ({ fileName, category }) => {
    return `/knowledge/uploads/${category}/${fileName}`;
  });
  mockTransaction();
});

describe("queueUploadedDocuments", () => {
  it("persists valid files, stores metadata and creates a queued upload job", async () => {
    const result = await queueUploadedDocuments({
      files: [
        makeFile("policy.pdf", 100, "application/pdf"),
        makeFile("notes.md", 50, "text/markdown"),
      ],
      category: "governance",
      userId: "user-1",
    });

    expect(result.jobId).toBe("job-1");
    expect(result.uploaded).toBe(2);
    expect(result.queued).toBe(2);
    expect(result.rejected).toHaveLength(0);
    expect(result.results).toEqual([
      expect.objectContaining({ fileName: "policy.pdf", status: "queued", contentType: "pdf" }),
      expect.objectContaining({ fileName: "notes.md", status: "queued", contentType: "markdown" }),
    ]);

    expect(mockedSave).toHaveBeenCalledTimes(2);
    expect(mockedSave).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: "policy.pdf", category: "governance" })
    );
    expect(mockedPrisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("stores document metadata and links it to the queued job", async () => {
    await queueUploadedDocuments({
      files: [makeFile("scheme.docx", 200, "docx")],
      category: "schemes",
      userId: "user-1",
    });

    const txMock = capturedTx as unknown as MockTx;
    expect(txMock).not.toBeNull();

    const docData = txMock.knowledgeDocument.create.mock.calls[0][0].data;
    expect(docData).toMatchObject({
      title: "scheme",
      category: "schemes",
      contentType: "docx",
      language: "en",
      content: "",
    });
    expect(docData.sourcePath).toContain("scheme.docx");
    expect(docData.checksum).toBeDefined();

    const jobData = txMock.ingestionJob.create.mock.calls[0][0].data;
    expect(jobData.type).toBe("upload");
    expect(jobData.status).toBe("queued");
    expect(jobData.documents.create[0]).toEqual({ documentId: "doc-1", status: "pending" });
  });

  it("rejects unsupported file types without persisting them", async () => {
    const result = await queueUploadedDocuments({
      files: [makeFile("virus.exe", 100), makeFile("ok.txt", 100, "text/plain")],
      category: "education",
      userId: "user-1",
    });

    expect(result.uploaded).toBe(1);
    expect(result.queued).toBe(1);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0].fileName).toBe("virus.exe");
    expect(mockedSave).toHaveBeenCalledTimes(1);
    expect(mockedSave).toHaveBeenCalledWith(expect.objectContaining({ fileName: "ok.txt" }));
  });

  it("rejects files over the size limit and creates no job", async () => {
    const result = await queueUploadedDocuments({
      files: [makeFile("huge.pdf", MAX_UPLOAD_SIZE_BYTES + 1, "application/pdf")],
      category: "legal",
      userId: "user-1",
    });

    expect(result.uploaded).toBe(0);
    expect(result.queued).toBe(0);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0].reason).toContain("MB");
    expect(mockedSave).not.toHaveBeenCalled();
    expect(mockedPrisma.$transaction).not.toHaveBeenCalled();
  });
});
describe("normalizeCategory", () => {
  it("maps known categories to slugs", () => {
    expect(normalizeCategory("Agriculture")).toBe("agriculture");
    expect(normalizeCategory("Taxation")).toBe("taxation");
    expect(normalizeCategory("healthcare")).toBe("healthcare");
  });

  it("falls back to governance for unknown values", () => {
    expect(normalizeCategory("nonsense")).toBe("governance");
    expect(normalizeCategory(undefined)).toBe("governance");
  });
});