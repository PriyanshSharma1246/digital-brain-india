-- Phase 9: Production Knowledge Base
-- Extends KnowledgeDocument with full metadata, adds chunk heading hierarchy,
-- document versions, ingestion jobs, search analytics, and quality checks.

-- AlterTable: KnowledgeDocument (add metadata columns)
ALTER TABLE "KnowledgeDocument" ADD COLUMN "description" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "subcategory" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "state" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "ministry" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "KnowledgeDocument" ADD COLUMN "sourceUrl" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "publishedAt" TIMESTAMP(3);
ALTER TABLE "KnowledgeDocument" ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "KnowledgeDocument" ADD COLUMN "version" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "checksum" TEXT;
ALTER TABLE "KnowledgeDocument" ADD COLUMN "contentType" TEXT NOT NULL DEFAULT 'markdown';
ALTER TABLE "KnowledgeDocument" ADD COLUMN "ingestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex: KnowledgeDocument metadata indexes
CREATE INDEX "KnowledgeDocument_category_idx" ON "KnowledgeDocument"("category");
CREATE INDEX "KnowledgeDocument_state_idx" ON "KnowledgeDocument"("state");
CREATE INDEX "KnowledgeDocument_ministry_idx" ON "KnowledgeDocument"("ministry");
CREATE INDEX "KnowledgeDocument_language_idx" ON "KnowledgeDocument"("language");
CREATE INDEX "KnowledgeDocument_updatedAt_idx" ON "KnowledgeDocument"("updatedAt");
CREATE UNIQUE INDEX "KnowledgeDocument_checksum_key" ON "KnowledgeDocument"("checksum");

-- AlterTable: KnowledgeChunk (add heading hierarchy + table preservation)
ALTER TABLE "KnowledgeChunk" ADD COLUMN "headingPath" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "KnowledgeChunk" ADD COLUMN "heading" TEXT;
ALTER TABLE "KnowledgeChunk" ADD COLUMN "hasTable" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex: KnowledgeChunk composite index
CREATE INDEX "KnowledgeChunk_documentId_chunkIndex_idx" ON "KnowledgeChunk"("documentId", "chunkIndex");

-- CreateTable: DocumentVersion
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: DocumentVersion
CREATE INDEX "DocumentVersion_documentId_createdAt_idx" ON "DocumentVersion"("documentId", "createdAt");

-- AddForeignKey: DocumentVersion
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "KnowledgeDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: IngestionJob
CREATE TABLE "IngestionJob" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "totalItems" INTEGER NOT NULL DEFAULT 0,
    "processedItems" INTEGER NOT NULL DEFAULT 0,
    "succeededItems" INTEGER NOT NULL DEFAULT 0,
    "failedItems" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "IngestionJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: IngestionJob
CREATE INDEX "IngestionJob_status_createdAt_idx" ON "IngestionJob"("status", "createdAt");

-- CreateTable: IngestionJobDocument
CREATE TABLE "IngestionJobDocument" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "IngestionJobDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: IngestionJobDocument
CREATE INDEX "IngestionJobDocument_jobId_status_idx" ON "IngestionJobDocument"("jobId", "status");

-- AddForeignKey: IngestionJobDocument
ALTER TABLE "IngestionJobDocument" ADD CONSTRAINT "IngestionJobDocument_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "IngestionJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: IngestionJobDocument
ALTER TABLE "IngestionJobDocument" ADD CONSTRAINT "IngestionJobDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "KnowledgeDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: IngestionLog
CREATE TABLE "IngestionLog" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "documentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IngestionLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: IngestionLog
CREATE INDEX "IngestionLog_jobId_createdAt_idx" ON "IngestionLog"("jobId", "createdAt");

-- AddForeignKey: IngestionLog
ALTER TABLE "IngestionLog" ADD CONSTRAINT "IngestionLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "IngestionJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: SearchEvent
CREATE TABLE "SearchEvent" (
    "id" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "filters" JSONB,
    "resultCount" INTEGER NOT NULL,
    "usedEmbeddings" BOOLEAN NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: SearchEvent
CREATE INDEX "SearchEvent_createdAt_idx" ON "SearchEvent"("createdAt");
CREATE INDEX "SearchEvent_query_idx" ON "SearchEvent"("query");
CREATE INDEX "SearchEvent_success_idx" ON "SearchEvent"("success");

-- CreateTable: QualityCheckResult
CREATE TABLE "QualityCheckResult" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "checkType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QualityCheckResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: QualityCheckResult
CREATE INDEX "QualityCheckResult_documentId_checkType_idx" ON "QualityCheckResult"("documentId", "checkType");

-- AddForeignKey: QualityCheckResult
ALTER TABLE "QualityCheckResult" ADD CONSTRAINT "QualityCheckResult_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "KnowledgeDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
