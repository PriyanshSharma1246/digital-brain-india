-- Phase 13.1: Workflow Versioning
-- Adds the immutable WorkflowVersion snapshot model plus the `version`
-- columns on Workflow and WorkflowRun.

-- AlterTable: Workflow
ALTER TABLE "Workflow" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable: WorkflowRun
ALTER TABLE "WorkflowRun" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable: WorkflowVersion
CREATE TABLE "WorkflowVersion" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "message" TEXT,
    "definition" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: WorkflowVersion
CREATE UNIQUE INDEX "WorkflowVersion_workflowId_version_key" ON "WorkflowVersion"("workflowId", "version");
CREATE INDEX "WorkflowVersion_workflowId_createdAt_idx" ON "WorkflowVersion"("workflowId", "createdAt");

-- AddForeignKey: WorkflowVersion_workflowId_fkey
ALTER TABLE "WorkflowVersion" ADD CONSTRAINT "WorkflowVersion_workflowId_fkey"
    FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;