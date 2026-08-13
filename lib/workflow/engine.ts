import { prisma } from "@/lib/prisma";
import { validateWorkflow } from "./validator";
import { executeWorkflowDefinition } from "./executor";
import { WorkflowDefinition } from "./types";
import { loadWorkflowVersionDefinition, workflowRowToDefinition } from "./versioning";
import { logEvent, logError } from "@/lib/logger";

/** Loads a workflow definition (with nodes + edges) from the database. */
export async function loadWorkflowById(id: string) {
  const wf = await prisma.workflow.findUnique({
    where: { id },
    include: { nodes: true, edges: true },
  });
  if (!wf) return null;
  return workflowRowToDefinition(wf);
}

export type ExecuteWorkflowOptions = {
  /** Pin the run to a saved workflow version snapshot instead of the live
   *  definition. Past runs remain reproducible even after the live state
   *  changes. */
  version?: number;
  /** Phase 13.2 — what triggered this run. */
  trigger?: "MANUAL" | "SCHEDULE" | "API" | "WEBHOOK";
};

/**
 * Validates and executes a workflow by id.
 *
 * @param workflowId  The workflow to execute.
 * @param userId      The authenticated user (used by handlers that need session context).
 * @param input       Optional JSON input variables injected into the workflow context.
 * @param options     Phase 13.1 — `version` pins the run to a saved snapshot.
 */
export async function executeWorkflow(
  workflowId: string,
  userId?: string,
  input?: Record<string, unknown>,
  options: ExecuteWorkflowOptions = {}
) {
  const pinnedVersion = options.version;
  const def =
    pinnedVersion == null
      ? await loadWorkflowById(workflowId)
      : await loadWorkflowVersionDefinition(workflowId, pinnedVersion);
  if (!def) {
    throw new Error("Workflow not found");
  }

  const versionNumber = pinnedVersion ?? def.version ?? 1;

  const validation = validateWorkflow(def);
  if (validation.length > 0) {
    // Store a failed run with validation errors.
    const run = await prisma.workflowRun.create({
      data: {
        workflowId,
        version: versionNumber,
        status: "failed",
        trigger: options.trigger ?? "MANUAL",
        startedAt: new Date(),
        finishedAt: new Date(),
        input: input == null ? undefined : JSON.parse(JSON.stringify(input)),
        error: JSON.stringify(validation.map((v) => v.message)),
      },
    });

    for (const v of validation) {
      await prisma.workflowExecutionLog.create({
        data: { runId: run.id, level: "error", message: v.message, timestamp: new Date() },
      });
    }

    logError("Workflow validation failed", { workflowId, version: versionNumber, errors: validation });
    return { runId: run.id, success: false, errors: validation };
  }

  // Create a run record.
  const run = await prisma.workflowRun.create({
    data: {
      workflowId,
      version: versionNumber,
      status: "running",
      trigger: options.trigger ?? "MANUAL",
      startedAt: new Date(),
      input: input == null ? undefined : JSON.parse(JSON.stringify(input)),
    },
  });
  const context = { runId: run.id, workflowId, userId, variables: input ?? {} };

  try {
    const result = await executeWorkflowDefinition(def, context);

    // Persist logs.
    for (const l of result.logs) {
      await prisma.workflowExecutionLog.create({
        data: {
          runId: run.id,
          level: l.level,
          message: l.message,
          metadata: l.metadata == null ? undefined : JSON.parse(JSON.stringify(l.metadata)),
          timestamp: new Date(),
        },
      });
    }

    // Determine the final output from END node(s) or best-effort aggregation.
    let finalOutput: Record<string, unknown> | null = null;
    for (const output of result.outputs) {
      if (output.success && output.output) {
        const out = output.output as Record<string, unknown>;
        if (out.resultKey === "output" && out.result !== undefined) {
          finalOutput = { result: out.result };
          break;
        }
        if (!finalOutput) finalOutput = out;
      }
    }

    // Phase 12.5 — run status must reflect node outcomes. A node returning
    // success:false (e.g. AGENT / RAG / CONNECTOR failure) or an executor
    // abort (cycle / hard limits) marks the run failed instead of recording
    // a "completed" run next to failed node steps.
    const failedNode = result.outputs.find((o) => !o.success);
    const aborted = result.success === false;
    const nodeFailure = failedNode?.error ?? "Workflow node failed";
    const failed = aborted || failedNode !== undefined;

    if (failed) {
      const errorMessage = aborted
        ? result.logs.find((l) => l.level === "error")?.message ?? "Workflow execution aborted"
        : nodeFailure;

      await prisma.workflowRun.update({
        where: { id: run.id },
        data: {
          status: "failed",
          finishedAt: new Date(),
          input: input == null ? undefined : JSON.parse(JSON.stringify(input)),
          output: finalOutput == null ? undefined : JSON.parse(JSON.stringify(finalOutput)),
          tokensUsed: result.tokensUsed ?? 0,
          executionTime: result.executionTimeMs,
          error: errorMessage,
        },
      });

      logError("Workflow run failed", {
        workflowId,
        runId: run.id,
        version: versionNumber,
        error: errorMessage,
      });
      return { runId: run.id, success: false, outputs: result.outputs, output: finalOutput, error: errorMessage };
    }

    await prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        status: "completed",
        finishedAt: new Date(),
        input: input == null ? undefined : JSON.parse(JSON.stringify(input)),
        output: finalOutput == null ? undefined : JSON.parse(JSON.stringify(finalOutput)),
        tokensUsed: result.tokensUsed ?? 0,
        executionTime: result.executionTimeMs,
      },
    });

    logEvent("info", "Workflow run completed", { workflowId, runId: run.id, version: versionNumber });
    return { runId: run.id, success: true, outputs: result.outputs, output: finalOutput };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logError("Workflow execution failed", { workflowId, version: versionNumber, error: message });
    await prisma.workflowRun.update({
      where: { id: run.id },
      data: { status: "failed", finishedAt: new Date(), error: message },
    });
    await prisma.workflowExecutionLog.create({
      data: { runId: run.id, level: "error", message: message, timestamp: new Date() },
    });
    return { runId: run.id, success: false, error: message };
  }
}

/** Lists all runs for a workflow, newest first. */
export async function listWorkflowRuns(workflowId: string) {
  const runs = await prisma.workflowRun.findMany({
    where: { workflowId },
    orderBy: { startedAt: "desc" },
    include: { logs: true },
  });
  return runs;
}

/** Returns a single run with its execution logs, or null. */
export async function getWorkflowRun(runId: string) {
  const run = await prisma.workflowRun.findUnique({
    where: { id: runId },
    include: {
      workflow: { select: { id: true, name: true } },
      logs: { orderBy: { timestamp: "asc" } },
    },
  });
  return run;
}
