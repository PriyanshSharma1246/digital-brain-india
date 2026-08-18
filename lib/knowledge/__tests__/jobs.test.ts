/**
 * Tests for the ingestion job processors (lib/knowledge/jobs.ts).
 *
 * Covers:
 *   - processUploadJob: reads persisted files and ingests them
 *   - processJob: dispatches to the correct processor
 */

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ingestionJob: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    ingestionJobDocument: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    ingestionLog: {
      create: jest.fn(),
    },
  },
}));
jest.mock("../ingest", () => ({
  ingestParsedDocument: jest.fn(),
}));
jest.mock("../loader", () => ({
  loadKnowledgeFromDirectory: jest.fn(),
}));
jest.mock("@/lib/fileProcessing", () => ({
  extractTextFromBuffer: jest.fn(),
}));
jest.mock("@/lib/logger", () => ({
  logEvent: jest.fn(),
  logError: jest.fn(),
}));
jest.mock("node:fs/promises", () => ({
  readFile: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { ingestParsedDocument } from "../ingest";
import { extractTextFromBuffer } from "@/lib/fileProcessing";
import { readFile } from "node:fs/promises";
import { processUploadJob, processJob } from "../jobs";

const mockedPrisma = prisma as unknown as {
  ingestionJob: {
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  ingestionJobDocument: {
    findMany: jest.Mock;
    updateMany: jest.Mock;
  };
};
const mockedIngest = ingestParsedDocument as jest.MockedFunction<typeof ingestParsedDocument>;
const mockedExtract = extractTextFromBuffer as jest.MockedFunction<typeof extractTextFromBuffer>;
const mockedReadFile = readFile as jest.MockedFunction<typeof readFile>;

function mockJobFind(job: Record<string, unknown>) {
  mockedPrisma.ingestionJob.findUnique.mockResolvedValue(job);
  mockedPrisma.ingestionJob.update.mockResolvedValue({});
  mockedPrisma.ingestionJobDocument.updateMany.mockResolvedValue({ count: 0 });
}

describe("processUploadJob", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("processes pending documents and marks job completed", async () => {
    mockJobFind({
      id: "job-1",
      type: "upload",
      status: "queued",
      documents: [
        {
          status: "pending",
          document: {
            id: "doc-1",
            title: "Test Doc",
            sourcePath: "/tmp/test.md",
            contentType: "markdown",
            category: "governance",
            source: "User upload",
            tags: ["governance"],
          },
        },
      ],
    });
    mockedReadFile.mockResolvedValue(Buffer.from("# Hello\nWorld"));
    mockedIngest.mockResolvedValue("created");

    await processUploadJob("job-1");

    expect(mockedReadFile).toHaveBeenCalledWith("/tmp/test.md");
    expect(mockedIngest).toHaveBeenCalledTimes(1);
    expect(mockedIngest).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/tmp/test.md",
        content: "# Hello\nWorld",
        contentType: "markdown",
      })
    );
    expect(mockedPrisma.ingestionJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-1" },
        data: expect.objectContaining({ status: "completed" }),
      })
    );
  });

  it("extracts text from PDF via extractTextFromBuffer", async () => {
    mockJobFind({
      id: "job-2",
      type: "upload",
      status: "queued",
      documents: [
        {
          status: "pending",
          document: {
            id: "doc-2",
            title: "Policy",
            sourcePath: "/tmp/policy.pdf",
            contentType: "pdf",
            category: "governance",
            source: "User upload",
            tags: [],
          },
        },
      ],
    });
    mockedReadFile.mockResolvedValue(Buffer.from("pdf-binary"));
    mockedExtract.mockResolvedValue("extracted pdf text");
    mockedIngest.mockResolvedValue("created");

    await processUploadJob("job-2");

    expect(mockedExtract).toHaveBeenCalledWith(Buffer.from("pdf-binary"), "Policy", "pdf");
    expect(mockedIngest).toHaveBeenCalledWith(
      expect.objectContaining({ content: "extracted pdf text", rawContent: "extracted pdf text" })
    );
  });

  it("handles missing source path as failure", async () => {
    mockJobFind({
      id: "job-3",
      type: "upload",
      status: "queued",
      documents: [
        {
          status: "pending",
          document: {
            id: "doc-3",
            title: "No Path",
            sourcePath: null,
            contentType: "markdown",
            category: "governance",
            source: "User upload",
            tags: [],
          },
        },
      ],
    });

    await processUploadJob("job-3");

    expect(mockedPrisma.ingestionJobDocument.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jobId: "job-3", documentId: "doc-3" },
        data: expect.objectContaining({ status: "failed" }),
      })
    );
  });

  it("marks job as failed when no job found", async () => {
    mockedPrisma.ingestionJob.findUnique.mockResolvedValue(null);

    await processUploadJob("nonexistent");

    expect(mockedPrisma.ingestionJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "nonexistent" },
        data: expect.objectContaining({ status: "failed" }),
      })
    );
  });
});

describe("processJob", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("dispatches upload jobs to processUploadJob", async () => {
    mockJobFind({
      id: "job-10",
      type: "upload",
      status: "queued",
      documents: [],
    });
    mockedIngest.mockResolvedValue("created");

    await processJob("job-10");

    expect(mockedPrisma.ingestionJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "job-10" },
        data: expect.objectContaining({ status: "running" }),
      })
    );
  });

  it("throws for running jobs", async () => {
    mockJobFind({
      id: "job-11",
      type: "upload",
      status: "running",
      documents: [],
    });

    await expect(processJob("job-11")).rejects.toThrow("already running");
  });

  it("throws for nonexistent jobs", async () => {
    mockedPrisma.ingestionJob.findUnique.mockResolvedValue(null);

    await expect(processJob("missing")).rejects.toThrow("not found");
  });
});
