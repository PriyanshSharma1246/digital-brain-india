-- Phase 13.2: Scheduled workflow execution
-- Adds the missing database objects required by schema.prisma:
--   * WorkflowRun.trigger — what triggered the run ("MANUAL" | "SCHEDULE" | ...)
--   * WorkflowSchedule  — persistent schedule for automatic workflow execution

-- AlterTable: WorkflowRun
ALTER TABLE "WorkflowRun" ADD COLUMN     "trigger" TEXT NOT NULL DEFAULT 'MANUAL';

-- CreateTable: WorkflowSchedule
CREATE TABLE "WorkflowSchedule" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "type" TEXT NOT NULL,
    "cronExpression" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastRunAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: WorkflowSchedule
CREATE INDEX "WorkflowSchedule_nextRunAt_enabled_idx" ON "WorkflowSchedule"("nextRunAt", "enabled");

-- CreateIndex: WorkflowSchedule (unique per workflow)
CREATE UNIQUE INDEX "WorkflowSchedule_workflowId_key" ON "WorkflowSchedule"("workflowId");

-- AddForeignKey: WorkflowSchedule_workflowId_fkey
ALTER TABLE "WorkflowSchedule" ADD CONSTRAINT "WorkflowSchedule_workflowId_fkey"
    FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;