/**
 * Phase 12.3 — Workflow Executor ⇆ AGENT node integration tests.
 *
 * Verifies the full executor path for workflows that contain an AGENT node:
 *   - the executor resolves the AGENT handler from the shared registry and
 *     runs it through the existing node graph execution;
 *   - orchestration events emitted by the handler are bridged into the run's
 *     execution log stream (AGENT_HANDOFF excluded);
 *   - orchestrator failure propagates to a failed NodeOutput plus an error
 *     log entry, and never throws out of the engine.
 *
 * The orchestrator module is fully mocked so the tests run without network
 * access or a database and independently of the Phase 12.3 orchestrator suite.
 */
import { executeWorkflowDefinition } from "../executor";
import { workflowRegistry } from "../registry";
import { agentHandler } from "../handlers/orchestratorHandler";
import { llmHandler } from "../handlers";
import {
  orchestrate,
  type AgentResult,
  type AgentRole,
  type OrchestrationOptions,
  type OrchestrationResult,
} from "@/lib/agents/orchestration";
import type { WorkflowContext, WorkflowDefinition } from "../types";

jest.mock("@/lib/agents/orchestration", () => ({
  orchestrate: jest.fn(),
}));

const mockedOrchestrate = orchestrate as jest.MockedFunction<typeof orchestrate>;

const context: WorkflowContext = {
  runId: "run-1",
  workflowId: "wf-1",
  userId: "user-1",
  variables: { region: "Karnataka" },
};

const definition: WorkflowDefinition = {
  id: "wf-1",
  name: "Agent workflow",
  ownerId: "user-1",
  nodes: [
    {
      id: "agent-1",
      type: "AGENT",
      name: "Analyst",
      configuration: { prompt: "Analyze the quarterly report", role: "executor", model: "gemini-2.0-flash" },
    },
    {
      id: "end-1",
      type: "END",
      name: "End",
      configuration: { resultKey: "output" },
    },
  ],
  edges: [{ id: "e1", sourceNode: "agent-1", targetNode: "end-1" }],
};

function mockAgentResult(overrides?: Partial<AgentResult>): AgentResult {
  return {
    stepId: "step-executor",
    role: "executor" as AgentRole,
    success: true,
    summary: "Done",
    startedAt: 1,
    finishedAt: 2,
    events: [],
    ...overrides,
  };
}

function mockOrchestrationResult(overrides?: Partial<OrchestrationResult>): OrchestrationResult {
  return {
    success: true,
    result: "Final answer",
    summary: "Done",
    events: [],
    agents: [],
    steps: [],
    ...overrides,
  };
}

function asOrchestrationOptions(call: unknown): OrchestrationOptions {
  return call as OrchestrationOptions;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedOrchestrate.mockReset();
});

describe("Workflow executor with AGENT nodes (Phase 12.3)", () => {
  test("AGENT node resolves to the orchestrator handler (registered, distinct from LLM)", () => {
    expect(workflowRegistry.get("AGENT")).toBe(agentHandler);
    expect(workflowRegistry.get("AGENT")).not.toBe(llmHandler);
  });

  test("executes a workflow containing an AGENT node and returns the orchestrator result", async () => {
    mockedOrchestrate.mockResolvedValue(
      mockOrchestrationResult({ result: "Final answer", agents: [mockAgentResult()] })
    );

    const result = await executeWorkflowDefinition(definition, context);

    expect(result.outputs).toHaveLength(2);

    const agentOut = result.outputs.find((o) => o.nodeId === "agent-1")!;
    expect(agentOut.success).toBe(true);
    expect(agentOut.output?.result).toBe("Final answer");
    expect(agentOut.output?.agents).toHaveLength(1);

    const endOut = result.outputs.find((o) => o.nodeId === "end-1")!;
    expect(endOut.success).toBe(true);
    expect(endOut.output?.resultKey).toBe("output");

    expect(mockedOrchestrate).toHaveBeenCalledTimes(1);
    const opts = asOrchestrationOptions(mockedOrchestrate.mock.calls[0][0]);
    // The node's prompt becomes the orchestration objective and the workflow
    // context (runId + variables) is forwarded to the orchestrator.
    expect(opts.objective).toBe("Analyze the quarterly report");
    expect(opts.runId).toBe("run-1");
    expect(opts.variables).toEqual({ region: "Karnataka" });
    expect(opts.model).toBe("gemini-2.0-flash");
    expect(opts.role).toBe("executor");
  });

  test("bridges orchestration events into the run's execution log stream", async () => {
    mockedOrchestrate.mockImplementation(async (options) => {
      options.onEvent?.({
        agentId: "agent-executor",
        role: "executor",
        timestamp: 1000,
        type: "AGENT_STARTED",
        status: "started",
      });
      options.onEvent?.({
        agentId: "agent-executor",
        role: "executor",
        timestamp: 2000,
        type: "AGENT_COMPLETED",
        status: "completed",
        resultSummary: "Done",
      });
      // The orchestrator emits a handoff after completion in multi-step mode;
      // it must NOT create a duplicate workflow log entry.
      options.onEvent?.({
        agentId: "agent-executor",
        role: "executor",
        timestamp: 3000,
        type: "AGENT_HANDOFF",
        status: "completed",
        resultSummary: "Done",
      });
      return mockOrchestrationResult({ result: "Final answer" });
    });

    const result = await executeWorkflowDefinition(definition, context);

    const agentLogs = result.logs.filter((l) => l.metadata?.nodeId === "agent-1");
    expect(agentLogs).toHaveLength(2);
    expect(agentLogs.map((l) => l.metadata?.eventType)).toEqual([
      "AGENT_STARTED",
      "AGENT_COMPLETED",
    ]);
    expect(agentLogs[0]).toMatchObject({
      level: "info",
      message: "AGENT_STARTED: executor",
      metadata: {
        nodeId: "agent-1",
        agentRole: "executor",
        eventType: "AGENT_STARTED",
        status: "started",
        timestamp: 1000,
      },
    });
    expect(agentLogs[1]).toMatchObject({
      level: "info",
      message: "AGENT_COMPLETED: executor — Done",
      metadata: {
        nodeId: "agent-1",
        agentRole: "executor",
        eventType: "AGENT_COMPLETED",
        status: "completed",
        resultSummary: "Done",
        timestamp: 2000,
      },
    });
  });

  test("records a failed AGENT node and its error log when the orchestrator fails", async () => {
    mockedOrchestrate.mockImplementation(async (options) => {
      options.onEvent?.({
        agentId: "agent-executor",
        role: "executor",
        timestamp: 1000,
        type: "AGENT_STARTED",
        status: "started",
      });
      options.onEvent?.({
        agentId: "agent-executor",
        role: "executor",
        timestamp: 2000,
        type: "AGENT_FAILED",
        status: "failed",
        resultSummary: "LLM failed",
      });
      return mockOrchestrationResult({
        success: false,
        result: "",
        summary: "LLM failed",
        error: "LLM failed",
        agents: [mockAgentResult({ success: false, error: "LLM failed", summary: "LLM failed" })],
      });
    });

    const result = await executeWorkflowDefinition(definition, context);

    const agentOut = result.outputs.find((o) => o.nodeId === "agent-1")!;
    expect(agentOut.success).toBe(false);
    expect(agentOut.error).toBe("LLM failed");

    const failedLog = result.logs.find((l) => l.metadata?.eventType === "AGENT_FAILED");
    expect(failedLog).toBeDefined();
    expect(failedLog?.level).toBe("error");
    expect(failedLog?.metadata).toMatchObject({
      nodeId: "agent-1",
      agentRole: "executor",
      status: "failed",
    });
  });

  test("never throws when the orchestrator throws unexpectedly", async () => {
    mockedOrchestrate.mockRejectedValue(new Error("orchestration crashed"));

    const result = await executeWorkflowDefinition(definition, context);

    const agentOut = result.outputs.find((o) => o.nodeId === "agent-1")!;
    expect(agentOut.success).toBe(false);
    expect(agentOut.error).toBe("orchestration crashed");

    expect(
      result.logs.some((l) => l.level === "error" && l.metadata?.nodeId === "agent-1")
    ).toBe(true);
  });
});
