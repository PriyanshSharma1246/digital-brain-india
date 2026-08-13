/**
 * Phase 12.5 — Workflow Engine status/log persistence tests.
 *
 * Verifies `executeWorkflow`'s database contract:
 *   - validation failures become failed runs with error log entries,
 *   - node failures (success:false outputs) mark the run failed,
 *   - executor aborts (cycle / limits) mark the run failed,
 *   - clean runs persist outputs, tokens and timing as completed,
 *   - every execution log line is persisted.
 *
 * The executor itself is mocked so the engine's DB behaviour is tested in
 * isolation; end-to-end handler wiring is covered by executorScenarios.test.ts.
 */
import { executeWorkflow } from "../engine";
import { executeWorkflowDefinition } from "../executor";

/* eslint-disable @typescript-eslint/no-explicit-any */

jest.mock("@/lib/prisma", () => ({
  prisma: {
    workflow: { findUnique: jest.fn() },
    workflowRun: { create: jest.fn(), update: jest.fn() },
    workflowExecutionLog: { create: jest.fn() },
    workflowVersion: { findUnique: jest.fn() },
  },
}));
jest.mock("../executor", () => ({ executeWorkflowDefinition: jest.fn() }));
jest.mock("@/lib/logger", () => ({ logEvent: jest.fn(), logError: jest.fn() }));

import { prisma } from "@/lib/prisma";

const mockedPrisma = prisma as unknown as {
  workflow: { findUnique: jest.Mock };
  workflowRun: { create: jest.Mock; update: jest.Mock };
  workflowExecutionLog: { create: jest.Mock };
  workflowVersion: { findUnique: jest.Mock };
};
const mockedExecutor = executeWorkflowDefinition as jest.MockedFunction<
  typeof executeWorkflowDefinition
>;

const row = {
  id: "wf-1",
  name: "Test workflow",
  description: null,
  ownerId: "user-1",
  status: "active",
  version: 2,
  nodes: [
    { id: "chat-1", name: "Chat", type: "CHAT", positionX: 0, positionY: 0, configuration: { prompt: "hi" } },
    { id: "end-1", name: "End", type: "END", positionX: 0, positionY: 0, configuration: null },
  ],
  edges: [{ id: "e1", sourceNode: "chat-1", targetNode: "end-1", condition: null }],
};

/** Gas for an executor result with the Phase 12.5 `success` flag. */
function mockResult(overrides: any = {}) {
  return {
    outputs: [
      { nodeId: "chat-1", success: true, output: { result: "hello", tokensUsed: 7 } },
      { nodeId: "end-1", success: true, output: { result: "hello", resultKey: "output" } },
    ],
    logs: [
      { level: "info", message: "Node chat-1 completed", metadata: { nodeId: "chat-1" } },
      { level: "info", message: "Node end-1 completed", metadata: { nodeId: "end-1" } },
      { level: "info", message: "Workflow execution finished" },
    ],
    tokensUsed: 7,
    executionTimeMs: 25,
    success: true,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrisma.workflow.findUnique.mockResolvedValue(row);
  mockedPrisma.workflowRun.create.mockResolvedValue({ id: "run-1" });
  mockedPrisma.workflowRun.update.mockResolvedValue({ id: "run-1" });
  mockedPrisma.workflowExecutionLog.create.mockResolvedValue({ id: "log-1" });
  mockedExecutor.mockResolvedValue(mockResult());
});

describe("Phase 12.5 - executeWorkflow (engine)", () => {
  test("marks a run failed when a node output reports success:false", async () => {
    mockedExecutor.mockResolvedValue(
      mockResult({
        outputs: [
          { nodeId: "agent-1", success: false, error: "LLM failed", output: null },
          { nodeId: "end-1", success: true, output: { result: "partial", resultKey: "output" } },
        ],
        success: true, // executor completed; engine must still fail the run
      })
    );

    const result = await executeWorkflow("wf-1", "user-1", { topic: "x" });

    expect(result.success).toBe(false);
    expect(result.error).toBe("LLM failed");

    const updateCall = mockedPrisma.workflowRun.update.mock.calls.find(
      (c) => c[0].where.id === "run-1"
    );
    expect(updateCall![0].data.status).toBe("failed");
    expect(updateCall![0].data.error).toBe("LLM failed");
    expect(updateCall![0].data.output).toEqual({ result: "partial" });
  });

  test("marks a run failed when the executor aborts (cycle / hard limit)", async () => {
    mockedExecutor.mockResolvedValue(
      mockResult({
        outputs: [],
        logs: [{ level: "error", message: "Workflow contains a cycle" }],
        success: false,
      })
    );

    const result = await executeWorkflow("wf-1", "user-1");

    expect(result.success).toBe(false);
    expect(result.error).toBe("Workflow contains a cycle");
    const updateCall = mockedPrisma.workflowRun.update.mock.calls.find(
      (c) => c[0].where.id === "run-1"
    );
    expect(updateCall![0].data.status).toBe("failed");
  });

  test("marks a run completed and persists END output, tokens and timing when everything succeeds", async () => {
    const result = await executeWorkflow("wf-1", "user-1", { region: "KN" });

    expect(result.success).toBe(true);
    expect(result.output).toEqual({ result: "hello" });

    const updateCall = mockedPrisma.workflowRun.update.mock.calls.find(
      (c) => c[0].where.id === "run-1"
    );
    expect(updateCall![0].data.status).toBe("completed");
    expect(updateCall![0].data.tokensUsed).toBe(7);
    expect(updateCall![0].data.executionTime).toBe(25);
    expect(updateCall![0].data.output).toEqual({ result: "hello" });
  });

  test("persists every execution log line for the run", async () => {
    await executeWorkflow("wf-1", "user-1");

    expect(mockedPrisma.workflowExecutionLog.create).toHaveBeenCalledTimes(3);
    expect(mockedPrisma.workflowExecutionLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ runId: "run-1", level: "info", message: "Node chat-1 completed" }),
    });
  });

  test("records a failed run with validation errors when the definition is invalid", async () => {
    mockedPrisma.workflow.findUnique.mockResolvedValue({ ...row, nodes: [], edges: [] });

    const result = await executeWorkflow("wf-1", "user-1");

    expect(result.success).toBe(false);
    expect(result.errors).toBeDefined();
    expect(mockedPrisma.workflowRun.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "failed" }),
    });

    const createData = mockedPrisma.workflowRun.create.mock.calls[0][0].data;
    expect(JSON.parse(createData.error)).toEqual(
      expect.arrayContaining([expect.stringContaining("Workflow has no nodes")])
    );
  });

  test("marks the run failed and logs the error when the executor throws", async () => {
    mockedExecutor.mockRejectedValue(new Error("orchestration exploded"));

    const result = await executeWorkflow("wf-1", "user-1");

    expect(result.success).toBe(false);
    expect(result.error).toBe("orchestration exploded");
    const updateCall = mockedPrisma.workflowRun.update.mock.calls.find(
      (c) => c[0].where.id === "run-1"
    );
    expect(updateCall![0].data.status).toBe("failed");
    expect(updateCall![0].data.error).toBe("orchestration exploded");
    expect(mockedPrisma.workflowExecutionLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ level: "error", message: "orchestration exploded" }),
    });
  });
});