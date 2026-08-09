/**
 * Phase 12.3 - AGENT workflow node handler tests.
 *
 * Verifies that the AGENT node correctly invokes the existing orchestrator,
 * bridges events to workflow logs, and returns the expected NodeOutput shape.
 * LLM / RAG / tool / logger dependencies are fully mocked so the tests run
 * without network access or a database.
 */

import { agentHandler } from "../handlers/orchestratorHandler";
import {
  orchestrate,
  type OrchestrationOptions,
  type OrchestrationResult,
} from "@/lib/agents/orchestration";
import type { AgentRole, AgentResult } from "@/lib/agents/orchestration";
import type { LLMResult } from "@/lib/ai/llm";
import type { Tool } from "@/lib/tools";
import type { WorkflowContext, WorkflowNode, WorkflowEventLog } from "../types";

jest.mock("@/lib/agents/orchestration", () => ({
  orchestrate: jest.fn(),
}));

jest.mock("@/lib/ai/llm", () => ({
  callLLM: jest.fn(),
}));

jest.mock("@/lib/ai/rag", () => ({
  retrieveRelevantChunks: jest.fn(),
}));

jest.mock("@/lib/tools", () => ({
  getTool: jest.fn(),
}));

jest.mock("@/lib/logger", () => ({
  logEvent: jest.fn(),
  logError: jest.fn(),
}));

import { callLLM } from "@/lib/ai/llm";
import { retrieveRelevantChunks } from "@/lib/ai/rag";
import { getTool } from "@/lib/tools";
import { logEvent, logError } from "@/lib/logger";

const mockedOrchestrate = orchestrate as jest.MockedFunction<typeof orchestrate>;
const mockedCallLLM = callLLM as jest.MockedFunction<typeof callLLM>;
const mockedRetrieveRelevantChunks = retrieveRelevantChunks as jest.MockedFunction<
  typeof retrieveRelevantChunks
>;
const mockedGetTool = getTool as jest.MockedFunction<typeof getTool>;
const mockedLogEvent = logEvent as jest.MockedFunction<typeof logEvent>;
const mockedLogError = logError as jest.MockedFunction<typeof logError>;

const baseContext: WorkflowContext = {
  runId: "run-123",
  workflowId: "wf-123",
  userId: "user-123",
  variables: {},
};

const baseNode: WorkflowNode = {
  id: "node-1",
  type: "AGENT",
  configuration: {
    prompt: "Test objective",
    role: "executor",
    model: "gemini-2.0-flash",
    temperature: 0.5,
    memoryEnabled: true,
    tools: ["calculator"],
  } as Record<string, unknown>,
};

/** Builds a minimal, fully-typed OrchestrationResult for mock resolution. */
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

function asOrchestrationOptions(call: unknown): OrchestrationOptions {
  return call as OrchestrationOptions;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedOrchestrate.mockReset();
  mockedCallLLM.mockReset();
  mockedRetrieveRelevantChunks.mockReset();
  mockedGetTool.mockReset();
  mockedLogEvent.mockReset();
  mockedLogError.mockReset();
});

describe("agentHandler", () => {
  it("validates that prompt is present", () => {
    expect(agentHandler.validate?.(baseNode)).toBe(true);
    expect(
      agentHandler.validate?.({ ...baseNode, configuration: { role: "executor" } } as WorkflowNode)
    ).toBe(false);
  });

  it("invokes orchestrate with correct options", async () => {
    mockedOrchestrate.mockResolvedValue(
      mockOrchestrationResult({
        result: "Final answer",
        agents: [mockAgentResult()],
      })
    );
    mockedCallLLM.mockResolvedValue({
      text: "Final answer",
      tokensUsed: 10,
      provider: "fallback",
    } as LLMResult);

    const output = await agentHandler.execute(baseContext, baseNode, []);

    expect(mockedOrchestrate).toHaveBeenCalledTimes(1);
    const opts = asOrchestrationOptions(mockedOrchestrate.mock.calls[0][0]);
    expect(opts.objective).toBe("Test objective");
    expect(opts.role).toBe("executor");
    expect(opts.model).toBe("gemini-2.0-flash");
    expect(opts.temperature).toBe(0.5);
    expect(opts.memoryEnabled).toBe(true);
    expect(opts.tools).toEqual(["calculator"]);
    expect(opts.runId).toBe("run-123");
    expect(opts.variables).toEqual({});
    expect(typeof opts.llm).toBe("function");
    expect(typeof opts.rag).toBe("function");
    expect(typeof opts.tool).toBe("function");
    expect(typeof opts.onEvent).toBe("function");
    expect(output.success).toBe(true);
    expect(output.output?.result).toBe("Final answer");
  });

  it("interpolates prompt variables from workflow inputs", async () => {
    mockedOrchestrate.mockResolvedValue(mockOrchestrationResult());
    const node: WorkflowNode = {
      ...baseNode,
      configuration: { prompt: "Analyze ${topic}", role: "executor" },
    };

    await agentHandler.execute(baseContext, node, [{ topic: "digital agriculture" }]);

    const opts = asOrchestrationOptions(mockedOrchestrate.mock.calls[0][0]);
    expect(opts.objective).toBe("Analyze digital agriculture");
  });

  it("returns agent metadata in output", async () => {
    mockedOrchestrate.mockResolvedValue(
      mockOrchestrationResult({
        result: "Answer",
        agents: [mockAgentResult({ role: "executor", summary: "Drafted a summary" })],
        steps: ["Step 1"],
      })
    );

    const output = await agentHandler.execute(baseContext, baseNode, []);

    expect(output.output?.result).toBe("Answer");
    expect(output.output?.agents as AgentResult[]).toHaveLength(1);
    expect((output.output?.agents as AgentResult[])[0].role).toBe("executor");
    expect(output.output?.steps as string[]).toEqual(["Step 1"]);
  });

  it("handles orchestration failure", async () => {
    mockedOrchestrate.mockResolvedValue(
      mockOrchestrationResult({
        success: false,
        result: "",
        summary: "LLM failed",
        agents: [mockAgentResult({ success: false, error: "LLM failed", summary: "LLM failed" })],
        error: "LLM failed",
      })
    );

    const output = await agentHandler.execute(baseContext, baseNode, []);

    expect(output.success).toBe(false);
    expect(output.error).toBe("LLM failed");
    expect((output.output?.agents as AgentResult[])[0].success).toBe(false);
  });

  it("maps orchestration events to workflow logs, skipping HANDOFF", async () => {
    mockedOrchestrate.mockResolvedValue(mockOrchestrationResult());

    const output = await agentHandler.execute(baseContext, baseNode, []);

    const opts = asOrchestrationOptions(mockedOrchestrate.mock.calls[0][0]);
    expect(typeof opts.onEvent).toBe("function");
    const onEvent = opts.onEvent as NonNullable<OrchestrationOptions["onEvent"]>;

    onEvent({
      agentId: "agent-executor",
      role: "executor",
      timestamp: 1000,
      type: "AGENT_STARTED",
      status: "started",
    });
    onEvent({
      agentId: "agent-executor",
      role: "executor",
      timestamp: 2000,
      type: "AGENT_COMPLETED",
      status: "completed",
      resultSummary: "Done",
    });
    onEvent({
      agentId: "agent-executor",
      role: "executor",
      timestamp: 3000,
      type: "AGENT_HANDOFF",
      status: "completed",
      resultSummary: "Done",
    });
    onEvent({
      agentId: "agent-executor",
      role: "executor",
      timestamp: 4000,
      type: "AGENT_FAILED",
      status: "failed",
      resultSummary: "Error",
    });

    // AGENT_HANDOFF must not produce a workflow log entry.
    expect(mockedLogEvent).not.toHaveBeenCalledWith(
      "info",
      "AGENT_HANDOFF: executor — Done",
      expect.anything()
    );

    const nodeEventCalls = mockedLogEvent.mock.calls.filter(([ , , meta]) => {
      const m = meta as Record<string, unknown> | undefined;
      return (
        !!m &&
        m.nodeId === "node-1" &&
        typeof m.eventType === "string"
      );
    });
    expect(nodeEventCalls).toHaveLength(3);

    expect(mockedLogEvent).toHaveBeenCalledWith(
      "info",
      "AGENT_STARTED: executor",
      expect.objectContaining({
        nodeId: "node-1",
        agentRole: "executor",
        eventType: "AGENT_STARTED",
        status: "started",
      })
    );
    expect(mockedLogEvent).toHaveBeenCalledWith(
      "info",
      "AGENT_COMPLETED: executor — Done",
      expect.objectContaining({
        nodeId: "node-1",
        agentRole: "executor",
        eventType: "AGENT_COMPLETED",
        status: "completed",
        resultSummary: "Done",
      })
    );
    expect(mockedLogEvent).toHaveBeenCalledWith(
      "error",
      "AGENT_FAILED: executor — Error",
      expect.objectContaining({
        nodeId: "node-1",
        agentRole: "executor",
        eventType: "AGENT_FAILED",
        status: "failed",
        resultSummary: "Error",
      })
    );

    // The handler exposes dashboard-compatible event logs via output.events.
    const eventLogs = (output.output?.events ?? []) as WorkflowEventLog[];
    expect(eventLogs).toHaveLength(3);
    expect(eventLogs.map((e) => e.metadata.eventType)).toEqual([
      "AGENT_STARTED",
      "AGENT_COMPLETED",
      "AGENT_FAILED",
    ]);
    expect(eventLogs[0].metadata).toEqual(
      expect.objectContaining({ nodeId: "node-1", agentRole: "executor", status: "started" })
    );
    expect(eventLogs[0].timestamp).toBe(1000);
  });

  it("configures tool execution through the shared tool registry", async () => {
    const mockTool = {
      id: "calculator",
      execute: jest.fn().mockResolvedValue({ success: true, output: "42", executionTime: 0 }),
    } as unknown as Tool;
    mockedGetTool.mockReturnValue(mockTool);
    mockedOrchestrate.mockResolvedValue(mockOrchestrationResult());

    const nodeWithTool: WorkflowNode = {
      ...baseNode,
      configuration: { ...baseNode.configuration, tools: ["calculator"] },
    };

    await agentHandler.execute(baseContext, nodeWithTool, []);

    const opts = asOrchestrationOptions(mockedOrchestrate.mock.calls[0][0]);
    expect(opts.tools).toEqual(["calculator"]);
    expect(typeof opts.tool).toBe("function");

    const callTool = opts.tool as (toolId: string, input: string) => Promise<string>;
    const toolOutput = await callTool("calculator", "Test objective");

    expect(mockedGetTool).toHaveBeenCalledWith("calculator");
    expect(mockTool.execute).toHaveBeenCalledWith("Test objective");
    expect(toolOutput).toBe("42");
  });

  it("falls back gracefully when a tool is not found", async () => {
    mockedGetTool.mockReturnValue(undefined);
    mockedOrchestrate.mockResolvedValue(mockOrchestrationResult());

    const nodeWithTool: WorkflowNode = {
      ...baseNode,
      configuration: { ...baseNode.configuration, tools: ["nonexistent"] },
    };

    const output = await agentHandler.execute(baseContext, nodeWithTool, []);

    const opts = asOrchestrationOptions(mockedOrchestrate.mock.calls[0][0]);
    const callTool = opts.tool as (toolId: string, input: string) => Promise<string>;
    const toolOutput = await callTool("nonexistent", "Test objective");

    expect(toolOutput).toContain("not found");
    expect(output.success).toBe(true);
    expect(mockedOrchestrate).toHaveBeenCalled();
  });

  it("logs and propagates handler exceptions as failed NodeOutput", async () => {
    mockedOrchestrate.mockRejectedValue(new Error("orchestration exploded"));

    const output = await agentHandler.execute(baseContext, baseNode, []);

    expect(output.success).toBe(false);
    expect(output.error).toBe("orchestration exploded");
    expect(mockedLogError).toHaveBeenCalledWith(
      "AGENT handler failed",
      expect.objectContaining({ nodeId: "node-1" })
    );
  });

  it("exposes per-agent metadata from the orchestration result", async () => {
    mockedOrchestrate.mockResolvedValue(
      mockOrchestrationResult({
        result: "Answer",
        summary: "Done",
        agents: [
          mockAgentResult({ stepId: "step-planner", role: "planner" as AgentRole }),
          mockAgentResult({ stepId: "step-executor", role: "executor", success: false, error: "x" }),
        ],
      })
    );

    const output = await agentHandler.execute(baseContext, baseNode, []);

    const agents = output.output?.agents as AgentResult[];
    expect(agents).toHaveLength(2);
    expect(agents[0].stepId).toBe("step-planner");
    expect(agents[1].error).toBe("x");
  });
});