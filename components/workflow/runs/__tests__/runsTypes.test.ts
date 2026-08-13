/**
 * Phase 12.5 — Execution dashboard timeline derivation tests.
 *
 * Verifies the run-history representation of workflow executions:
 *   - normalizeStatus / normalizeLevel map backend strings to UI types,
 *   - deriveSteps builds ordered COMPLETED / FAILED / PENDING steps,
 *   - AGENT nodes expand into per-role steps (Phase 12.3 event logs),
 *   - durations derive from event timestamps and errors surface on the step.
 */
import {
  deriveSteps,
  normalizeLevel,
  normalizeStatus,
  type ExecutionLog,
  type RunNodeMeta,
  type WorkflowRun,
} from "../types";

describe("Phase 12.5 - normalizeStatus / normalizeLevel", () => {
  test("maps backend run status strings", () => {
    expect(normalizeStatus("running")).toBe("RUNNING");
    expect(normalizeStatus("completed")).toBe("COMPLETED");
    expect(normalizeStatus("success")).toBe("COMPLETED");
    expect(normalizeStatus("failed")).toBe("FAILED");
    expect(normalizeStatus("cancelled")).toBe("FAILED");
    expect(normalizeStatus(null)).toBe("PENDING");
  });

  test("maps log levels", () => {
    expect(normalizeLevel("warn")).toBe("warn");
    expect(normalizeLevel("warning")).toBe("warn");
    expect(normalizeLevel("error")).toBe("error");
    expect(normalizeLevel("debug")).toBe("debug");
    expect(normalizeLevel("info")).toBe("info");
    expect(normalizeLevel(null)).toBe("info");
  });
});

describe("Phase 12.5 - deriveSteps (dashboard timeline)", () => {
  const nodes: RunNodeMeta[] = [
    { id: "chat-1", name: "Chat", type: "CHAT" },
    { id: "agent-1", name: "Research", type: "AGENT" },
    { id: "exec-1", name: "Execute", type: "AGENT" },
    { id: "end-1", name: "End", type: "END" },
  ];

  const logs: ExecutionLog[] = [
    {
      id: "l1",
      timestamp: "2026-01-01T00:00:01.000Z",
      level: "info",
      message: "Node chat-1 completed",
      metadata: { nodeId: "chat-1" },
    },
    {
      id: "l2",
      timestamp: "2026-01-01T00:00:02.000Z",
      level: "info",
      message: "AGENT_STARTED: planner",
      metadata: { nodeId: "agent-1", agentRole: "planner", eventType: "AGENT_STARTED", status: "started", timestamp: 2000 },
    },
    {
      id: "l3",
      timestamp: "2026-01-01T00:00:03.000Z",
      level: "info",
      message: "AGENT_COMPLETED: planner",
      metadata: { nodeId: "agent-1", agentRole: "planner", eventType: "AGENT_COMPLETED", status: "completed", timestamp: 3000, resultSummary: "Plan ready" },
    },
    {
      id: "l4",
      timestamp: "2026-01-01T00:00:04.000Z",
      level: "error",
      message: "AGENT_FAILED: executor — crashed",
      metadata: { nodeId: "exec-1", agentRole: "executor", eventType: "AGENT_FAILED", status: "failed", timestamp: 4000 },
    },
  ];

  const run: WorkflowRun = {
    id: "run-1",
    workflowId: "wf-1",
    status: "COMPLETED",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:05.000Z",
    logs,
  };

  test("returns [] for a null run or empty node list", () => {
    expect(deriveSteps(null, nodes)).toEqual([]);
    expect(deriveSteps(run, [])).toEqual([]);
  });

  test("derives ordered steps: completed node, per-role agent steps, failed step, pending step", () => {
    const steps = deriveSteps(run, nodes);

    expect(steps).toHaveLength(4);

    const chatStep = steps[0];
    expect(chatStep.id).toBe("chat-1");
    expect(chatStep.status).toBe("COMPLETED");
    expect(chatStep.type).toBe("Trigger"); // displayNodeType("CHAT")
    expect(chatStep.agentRole).toBeUndefined();

    const plannerStep = steps[1];
    expect(plannerStep.id).toBe("agent-1-planner");
    expect(plannerStep.name).toContain("planner");
    expect(plannerStep.status).toBe("COMPLETED");
    expect(plannerStep.agentRole).toBe("planner");
    expect(plannerStep.summary).toBe("Plan ready");
    // Duration derived from event timestamps (2000ms -> 3000ms).
    expect(plannerStep.duration).toBe(1000);

    const execStep = steps[2];
    expect(execStep.id).toBe("exec-1-executor");
    expect(execStep.status).toBe("FAILED");
    expect(execStep.error).toBe("AGENT_FAILED: executor — crashed");

    const endStep = steps[3];
    expect(endStep.id).toBe("end-1");
    expect(endStep.status).toBe("PENDING");
    expect(endStep.error).toBeNull();
  });

  test("marks a node FAILED when it has an error log", () => {
    const failedRun: WorkflowRun = {
      ...run,
      logs: [
        {
          id: "lx",
          timestamp: "2026-01-01T00:00:01.000Z",
          level: "error",
          message: "Execution failed for node agent-1",
          metadata: { nodeId: "agent-1", error: "boom" },
        },
      ],
    };

    const steps = deriveSteps(failedRun, nodes);
    const agentStep = steps.find((s) => s.nodeId === "agent-1");
    expect(agentStep?.status).toBe("FAILED");
    expect(agentStep?.error).toBe("Execution failed for node agent-1");
  });
});