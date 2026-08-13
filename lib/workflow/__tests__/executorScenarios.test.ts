/**
 * Phase 12.5 — End-to-End Workflow Scenario Tests.
 *
 * Exercises the REAL executor + node registry + built-in handlers (a full
 * in-process workflow run) across the Phase 11/12.3/13 feature surface:
 *
 *   1. CHAT → END
 *   2. AGENT → END
 *   3. AGENT → RAG → END
 *   4. AGENT → AGENT → END
 *   5. AGENT → CONNECTOR → END
 *   6. CONDITION branching
 *   7. AGENT failure handling
 *   8. RAG / tool failure handling
 *   9. Prompt variable interpolation
 *  10. Execution logging + dashboard timeline payload
 *
 * Only the external infrastructure (Gemini, orchestrator, RAG search,
 * connectors, conversations, live search, logger) is mocked; the workflow
 * engine itself runs as it would in production.
 */
import { executeWorkflowDefinition } from "../executor";
import { routeQuery } from "@/lib/aiRouter";
import { getAgent, type AgentDefinition, type AgentId } from "@/lib/agents";
import { searchKnowledge } from "@/lib/ai/rag";
import { buildChatPrompt } from "@/lib/ai/promptBuilder";
import { getConnector } from "@/lib/connectors/registry";
import {
  orchestrate,
  type AgentRole,
  type AgentResult,
} from "@/lib/agents/orchestration";
import type { WorkflowContext, WorkflowDefinition, WorkflowEdge, WorkflowNode } from "../types";
import type { ConnectorResult } from "@/lib/connectors/types";
import type { RetrieveResult } from "@/lib/ai/search";

/* eslint-disable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// External infrastructure mocks
// ---------------------------------------------------------------------------

let generateContent: jest.Mock;

jest.mock("@google/genai", () => ({
  GoogleGenAI: jest.fn(),
}));

jest.mock("@/lib/logger", () => ({ logEvent: jest.fn(), logError: jest.fn() }));
jest.mock("@/lib/aiRouter", () => ({ routeQuery: jest.fn(), detectModule: jest.fn() }));
jest.mock("@/lib/agents", () => ({ getAgent: jest.fn(), AGENT_DEFINITIONS: [] }));
jest.mock("@/lib/ai/rag", () => ({
  searchKnowledge: jest.fn(),
  retrieveRelevantChunks: jest.fn(),
}));
jest.mock("@/lib/ai/promptBuilder", () => ({ buildChatPrompt: jest.fn() }));
jest.mock("@/lib/liveIntelligence", () => ({ searchLiveWeb: jest.fn() }));
jest.mock("@/lib/connectors/registry", () => ({
  getConnector: jest.fn(),
  getAllConnectors: jest.fn(() => []),
}));
jest.mock("@/lib/conversations", () => ({ listMessages: jest.fn(), addMessage: jest.fn() }));
jest.mock("@/lib/ai/llm", () => ({ callLLM: jest.fn() }));
jest.mock("@/lib/agents/orchestration", () => ({ orchestrate: jest.fn() }));
jest.mock("@/lib/tools", () => ({ getTool: jest.fn(), getAllTools: jest.fn(() => []) }));

const mockedRouteQuery = routeQuery as jest.MockedFunction<typeof routeQuery>;
const mockedGetAgent = getAgent as jest.MockedFunction<typeof getAgent>;
const mockedSearchKnowledge = searchKnowledge as jest.MockedFunction<typeof searchKnowledge>;
const mockedBuildChatPrompt = buildChatPrompt as jest.MockedFunction<typeof buildChatPrompt>;
const mockedGetConnector = getConnector as jest.MockedFunction<typeof getConnector>;
const mockedOrchestrate = orchestrate as jest.MockedFunction<typeof orchestrate>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeContext(variables: Record<string, unknown> = {}): WorkflowContext {
  return {
    runId: "run-test",
    workflowId: "wf-test",
    userId: "user-1",
    variables,
  };
}

function node(id: string, type: string, configuration?: Record<string, unknown> | null): WorkflowNode {
  return { id, type, name: id, configuration: configuration ?? null };
}

function edge(id: string, source: string, target: string, condition?: string | null): WorkflowEdge {
  return { id, sourceNode: source, targetNode: target, condition: condition ?? null };
}

function def(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowDefinition {
  return { id: "wf-test", name: "test", ownerId: "user-1", status: "active", version: 1, nodes, edges };
}

function makeOrchestrationResult(overrides?: Partial<Awaited<ReturnType<typeof orchestrate>>>) {
  return {
    success: true,
    result: "Compiled answer",
    summary: "Done",
    events: [],
    agents: [],
    steps: [],
    ...overrides,
  };
}

function makeAgentResult(
  overrides?: Partial<Pick<AgentResult, "success" | "error" | "summary" | "role">>
): AgentResult {
  return {
    stepId: "step-1",
    role: "executor" as AgentRole,
    success: true,
    summary: "Done",
    startedAt: 1,
    finishedAt: 2,
    events: [],
    ...overrides,
  };
}

function makeRetrieveResult(chunkContent = "PM-KISAN gives ₹6,000 per year."): RetrieveResult {
  return {
    chunks: [
      {
        chunkId: "c1",
        content: chunkContent,
        chunkIndex: 0,
        documentTitle: "PM-KISAN Scheme",
        category: "agriculture",
        source: "Ministry of Agriculture",
        sourcePath: null,
        sourceUrl: "https://example.gov/pm-kisan",
        heading: "Benefits",
        headingPath: ["Home", "Benefits"],
        hasTable: false,
        score: 0.92,
      },
    ],
    usedEmbeddings: false,
    latencyMs: 2,
  };
}

function makeConnectorResult(items: { title: string; source: string }[]): ConnectorResult {
  return {
    connectorId: "data-gov",
    query: "q",
    summary: `${items.length} result(s)`,
    items,
    timestamp: Date.now(),
  };
}

function installGeminiMock(text = "Mock Gemini response", tokensUsed = 7): void {
  generateContent = jest.fn().mockResolvedValue({
    text,
    usageMetadata: { totalTokenCount: tokensUsed },
  });
  (jest.requireMock("@google/genai").GoogleGenAI as jest.Mock).mockImplementation(() => ({
    models: { generateContent },
  }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedRouteQuery.mockReturnValue({ agentId: "general", score: 0, isSpecialist: false });
  mockedGetAgent.mockImplementation((agentId) => ({
    id: (agentId ?? "general") as AgentId,
    name: "Agent",
    description: "",
    icon: "",
    systemPrompt: "You are a test agent.",
    supportedCategories: [],
    preferredKnowledgeSources: [],
    enabledTools: [],
  } as AgentDefinition));
  mockedBuildChatPrompt.mockImplementation(({ message }) => ({ prompt: `built:${message}` } as any));
  mockedSearchKnowledge.mockResolvedValue(makeRetrieveResult());
  installGeminiMock();
});

// ---------------------------------------------------------------------------
// Scenario set-up
// ---------------------------------------------------------------------------

const context = makeContext({ region: "Karnataka", topic: "agriculture", audience: "farmers" });

describe("Phase 12.5 - end-to-end workflow scenarios", () => {
  test("1. CHAT -> END: routes through agent, calls Gemini, collects output", async () => {
    const workflow = def(
      [node("chat-1", "CHAT", { prompt: "Weather in Bangalore" }), node("end-1", "END", { resultKey: "output" })],
      [edge("e1", "chat-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["chat-1", "end-1"]);

    const chat = result.outputs[0];
    expect(chat.success).toBe(true);
    expect((chat.output as Record<string, unknown>).result).toBe("Mock Gemini response");
    expect(mockedRouteQuery).toHaveBeenCalledWith("Weather in Bangalore");

    const end = result.outputs[1];
    expect(end.success).toBe(true);
    expect((end.output as Record<string, unknown>).resultKey).toBe("output");
    expect((end.output as Record<string, unknown>).result).toBe("Mock Gemini response");
  });

  test("2. AGENT -> END: orchestrator result flows to the end node", async () => {
    mockedOrchestrate.mockResolvedValue(
      makeOrchestrationResult({
        result: "Analysis complete",
        agents: [makeAgentResult()],
      }) as Awaited<ReturnType<typeof orchestrate>>
    );

    const workflow = def(
      [node("agent-1", "AGENT", { prompt: "Analyze fertilizer subsidies", role: "executor" }), node("end-1", "END", {})],
      [edge("e1", "agent-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["agent-1", "end-1"]);

    const agent = result.outputs[0];
    expect(agent.success).toBe(true);
    expect((agent.output as Record<string, unknown>).result).toBe("Analysis complete");
    expect((agent.output as Record<string, unknown>).agents).toHaveLength(1);

    expect(mockedOrchestrate).toHaveBeenCalledTimes(1);
    expect(mockedOrchestrate.mock.calls[0][0].objective).toBe("Analyze fertilizer subsidies");
    expect(mockedOrchestrate.mock.calls[0][0].runId).toBe("run-test");
    expect(mockedOrchestrate.mock.calls[0][0].variables).toEqual(context.variables);
  });

  test("3. AGENT -> RAG -> END: agent result feeds the RAG query and retrieved chunks are returned", async () => {
    mockedOrchestrate.mockResolvedValue(
      makeOrchestrationResult({ result: "Fertilizer subsidy schemes exist" }) as Awaited<
        ReturnType<typeof orchestrate>
      >
    );

    const workflow = def(
      [
        node("agent-1", "AGENT", { prompt: "Find schemes about ${topic} in ${region}" }),
        node("rag-1", "RAG", { query: "Search: ${result}", topK: 3 }),
        node("end-1", "END", {}),
      ],
      [edge("e1", "agent-1", "rag-1"), edge("e2", "rag-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["agent-1", "rag-1", "end-1"]);

    // The interpolated agent objective used the injected run variables.
    expect(mockedOrchestrate.mock.calls[0][0].objective).toBe(
      "Find schemes about agriculture in Karnataka"
    );
    // The RAG node's query interpolated the AGENT node's output.
    expect(mockedSearchKnowledge).toHaveBeenCalledWith("Search: Fertilizer subsidy schemes exist", {
      topK: 3,
    });

    const rag = result.outputs[1];
    expect(rag.success).toBe(true);
    const ragOut = rag.output as Record<string, unknown>;
    expect(ragOut.hitCount).toBe(1);
    expect((ragOut.result as Array<{ content: string }>)[0].content).toContain("PM-KISAN");
  });

  test("4. AGENT -> AGENT -> END: second agent receives the first agent's output", async () => {
    mockedOrchestrate
      .mockResolvedValueOnce(
        makeOrchestrationResult({ result: "Plan one" }) as Awaited<ReturnType<typeof orchestrate>>
      )
      .mockResolvedValueOnce(
        makeOrchestrationResult({ result: "Drafted report" }) as Awaited<
          ReturnType<typeof orchestrate>
        >
      );

    const workflow = def(
      [
        node("agent-a", "AGENT", { prompt: "Plan the analysis" }),
        node("agent-b", "AGENT", { prompt: "Draft from ${result}" }),
        node("end-1", "END", {}),
      ],
      [edge("e1", "agent-a", "agent-b"), edge("e2", "agent-b", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["agent-a", "agent-b", "end-1"]);
    expect(mockedOrchestrate).toHaveBeenCalledTimes(2);
    // Data passed between nodes: agent-b's objective interpolates agent-a's result.
    expect(mockedOrchestrate.mock.calls[1][0].objective).toBe("Draft from Plan one");
    expect((result.outputs[1].output as Record<string, unknown>).result).toBe("Drafted report");
  });

  test("5. AGENT -> CONNECTOR -> END: agent output becomes the connector query", async () => {
    mockedOrchestrate.mockResolvedValue(
      makeOrchestrationResult({ result: "farming loans" }) as Awaited<ReturnType<typeof orchestrate>>
    );
    const search = jest
      .fn()
      .mockResolvedValue(makeConnectorResult([{ title: "Kisan Credit Card", source: "data.gov.in" }]));
    mockedGetConnector.mockReturnValue({
      id: "data-gov",
      name: "Data.gov.in",
      description: "",
      isAvailable: jest.fn().mockResolvedValue(true),
      search,
    });

    const workflow = def(
      [
        node("agent-1", "AGENT", { prompt: "Find connectors about loans" }),
        node("conn-1", "CONNECTOR", { connector: "data-gov", query: "${result}" }),
        node("end-1", "END", {}),
      ],
      [edge("e1", "agent-1", "conn-1"), edge("e2", "conn-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["agent-1", "conn-1", "end-1"]);
    expect(search).toHaveBeenCalledWith("farming loans");

    const conn = result.outputs[1];
    expect(conn.success).toBe(true);
    expect((conn.output as Record<string, unknown>).items).toHaveLength(1);
    expect((conn.output as Record<string, unknown>).connector).toBe("data-gov");
  });

  test("6. CONDITION branching: only the matching branch executes", async () => {
    installGeminiMock("branch answer", 7); // tokensUsed = 7

    // CONDITION evaluates `tokensUsed >= 5` -> true; only the `true` branch runs.
    const workflow = def(
      [
        node("chat-1", "CHAT", { prompt: "classify" }),
        node("cond-1", "CONDITION", { expression: "${tokensUsed} >= 5" }),
        node("taken", "LLM", { prompt: "taken branch" }),
        node("not-taken", "LLM", { prompt: "not taken branch" }),
        node("end-1", "END", {}),
      ],
      [
        edge("e1", "chat-1", "cond-1"),
        edge("e2", "cond-1", "taken", "${result} == true"),
        edge("e3", "cond-1", "not-taken", "${result} == false"),
        edge("e4", "taken", "end-1"),
      ]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    // Skipped nodes produce no output, so they do not appear in the sequence.
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["chat-1", "cond-1", "taken", "end-1"]);

    const condOut = result.outputs.find((o) => o.nodeId === "cond-1");
    expect(condOut?.success).toBe(true);
    expect((condOut?.output as Record<string, unknown>).result).toBe(true);

    const prompts = generateContent.mock.calls.map(
      (c) => (c[0] as { contents: { parts: { text: string }[] }[] }).contents[0].parts[0].text
    );
    expect(prompts).toContain("taken branch");
    expect(prompts).not.toContain("not taken branch");

    expect(result.outputs.find((o) => o.nodeId === "not-taken")).toBeUndefined();
  });

  test("6b. CONDITION branching: false branch executes while the true branch is skipped", async () => {
    // tokensUsed is 7 but the expression is never true, so the false branch runs.
    const workflow = def(
      [
        node("chat-1", "CHAT", { prompt: "classify" }),
        node("cond-1", "CONDITION", { expression: "${tokensUsed} < 0" }),
        node("taken", "LLM", { prompt: "taken branch" }),
        node("not-taken", "LLM", { prompt: "not taken branch" }),
        node("end-1", "END", {}),
      ],
      [
        edge("e1", "chat-1", "cond-1"),
        edge("e2", "cond-1", "taken", "${result} == true"),
        edge("e3", "cond-1", "not-taken", "${result} == false"),
        edge("e4", "taken", "end-1"),
      ]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["chat-1", "cond-1", "not-taken"]);
    expect(result.outputs.find((o) => o.nodeId === "taken")).toBeUndefined();

    const prompts = generateContent.mock.calls.map(
      (c) => (c[0] as { contents: { parts: { text: string }[] }[] }).contents[0].parts[0].text
    );
    expect(prompts).toContain("not taken branch");
    expect(prompts).not.toContain("taken branch");
  });

  test("7. AGENT failure handling: node fails, error is logged, run still completes the graph", async () => {
    mockedOrchestrate.mockImplementation(async (options) => {
      options.onEvent?.({
        agentId: "agent-1",
        role: "executor",
        timestamp: 1000,
        type: "AGENT_STARTED",
        status: "started",
      });
      options.onEvent?.({
        agentId: "agent-1",
        role: "executor",
        timestamp: 2000,
        type: "AGENT_FAILED",
        status: "failed",
        resultSummary: "LLM failed",
      });
      return makeOrchestrationResult({
        success: false,
        result: "",
        summary: "LLM failed",
        error: "LLM failed",
        agents: [makeAgentResult({ success: false, error: "LLM failed", summary: "LLM failed" })],
      }) as unknown as Awaited<ReturnType<typeof orchestrate>>;
    });

    const workflow = def(
      [node("agent-1", "AGENT", { prompt: "will fail" }), node("end-1", "END", {})],
      [edge("e1", "agent-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    // The executor keeps walking the graph (defensive handlers never throw).
    expect(result.success).toBe(true);
    expect(result.outputs.map((o) => o.nodeId)).toEqual(["agent-1", "end-1"]);

    const agent = result.outputs[0];
    expect(agent.success).toBe(false);
    expect(agent.error).toBe("LLM failed");

    // AGENT_FAILED event is bridged into the run's log stream as an error.
    const failedEvent = result.logs.find((l) => l.metadata?.eventType === "AGENT_FAILED");
    expect(failedEvent).toBeDefined();
    expect(failedEvent?.level).toBe("error");
    expect(failedEvent?.metadata).toMatchObject({
      nodeId: "agent-1",
      agentRole: "executor",
      status: "failed",
    });

    // The failed node's error is also recorded as a generic node-level log.
    expect(
      result.logs.some((l) => l.level === "error" && l.metadata?.nodeId === "agent-1")
    ).toBe(true);
  });

  test("8. RAG failure handling: search errors degrade to a failed node with an error log", async () => {
    mockedSearchKnowledge.mockRejectedValue(new Error("embedding store down"));

    const workflow = def(
      [node("rag-1", "RAG", { query: "find docs" }), node("end-1", "END", {})],
      [edge("e1", "rag-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    expect(result.success).toBe(true); // executor completes; the engine marks the run failed
    const rag = result.outputs.find((o) => o.nodeId === "rag-1");
    expect(rag?.success).toBe(false);
    expect(rag?.error).toBe("embedding store down");

    const errorLog = result.logs.find((l) => l.level === "error" && l.metadata?.nodeId === "rag-1");
    expect(errorLog).toBeDefined();
    // The rest of the graph still executes (continue-other-branches behaviour).
    expect(result.outputs.find((o) => o.nodeId === "end-1")?.success).toBe(true);
  });

  test("8b. CONNECTOR/tool failure handling: upstream API errors become a failed node", async () => {
    const search = jest.fn().mockRejectedValue(new Error("Upstream API error"));
    mockedGetConnector.mockReturnValue({
      id: "data-gov",
      name: "Data.gov.in",
      description: "",
      isAvailable: jest.fn().mockResolvedValue(true),
      search,
    });

    const workflow = def(
      [node("conn-1", "CONNECTOR", { connector: "data-gov", query: "crop" }), node("end-1", "END", {})],
      [edge("e1", "conn-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    const conn = result.outputs.find((o) => o.nodeId === "conn-1");
    expect(conn?.success).toBe(false);
    expect(conn?.error).toBe("Upstream API error");
    expect(
      result.logs.some((l) => l.level === "error" && l.metadata?.nodeId === "conn-1")
    ).toBe(true);
  });

  test("9. Prompt variable interpolation: run variables reach LLM and CHAT prompts", async () => {
    // LLM node: prompt interpolates ${topic} and ${audience} from run variables.
    const llmWorkflow = def(
      [node("llm-1", "LLM", { prompt: "Explain ${topic} to ${audience}" }), node("end-1", "END", {})],
      [edge("e1", "llm-1", "end-1")]
    );
    await executeWorkflowDefinition(llmWorkflow, context);

    const sent = generateContent.mock.calls[0][0] as { contents: { parts: { text: string }[] }[] };
    expect(sent.contents[0].parts[0].text).toBe("Explain agriculture to farmers");

    // CHAT node: interpolated message is passed to the prompt builder.
    const chatWorkflow = def(
      [
        node("chat-1", "CHAT", { prompt: "Greet ${audience} in ${region}" }),
        node("end-1", "END", {}),
      ],
      [edge("e1", "chat-1", "end-1")]
    );
    await executeWorkflowDefinition(chatWorkflow, context);

    expect(mockedBuildChatPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Greet farmers in Karnataka" })
    );
  });

  test("10. Execution logging: per-node lines, bridged AGENT events, and the finishing line", async () => {
    mockedOrchestrate.mockImplementation(async (options) => {
      options.onEvent?.({
        agentId: "agent-1",
        role: "researcher",
        timestamp: 1000,
        type: "AGENT_STARTED",
        status: "started",
      });
      options.onEvent?.({
        agentId: "agent-1",
        role: "researcher",
        timestamp: 2000,
        type: "AGENT_COMPLETED",
        status: "completed",
        resultSummary: "Gathered sources",
      });
      // AGENT_HANDOFF must not produce a workflow log entry.
      options.onEvent?.({
        agentId: "agent-1",
        role: "researcher",
        timestamp: 3000,
        type: "AGENT_HANDOFF",
        status: "completed",
      });
      return makeOrchestrationResult({
        result: "Summary",
        agents: [makeAgentResult()],
      }) as Awaited<ReturnType<typeof orchestrate>>;
    });

    const workflow = def(
      [
        node("chat-1", "CHAT", { prompt: "hello" }),
        node("agent-1", "AGENT", { prompt: "research" }),
        node("end-1", "END", {}),
      ],
      [edge("e1", "chat-1", "agent-1"), edge("e2", "agent-1", "end-1")]
    );

    const result = await executeWorkflowDefinition(workflow, context);

    // Generic per-node completion line for nodes without granular events.
    expect(
      result.logs.some((l) => l.message === "Node chat-1 completed" && l.metadata?.nodeId === "chat-1")
    ).toBe(true);

    // Granular AGENT events are bridged into the persisted log stream.
    const agentLogs = result.logs.filter((l) => l.metadata?.nodeId === "agent-1");
    expect(agentLogs.map((l) => l.metadata?.eventType)).toEqual([
      "AGENT_STARTED",
      "AGENT_COMPLETED",
    ]);
    expect(agentLogs[0]).toMatchObject({
      level: "info",
      message: "AGENT_STARTED: researcher",
      metadata: { agentRole: "researcher", status: "started", timestamp: 1000 },
    });
    expect(agentLogs[1]).toMatchObject({
      level: "info",
      message: "AGENT_COMPLETED: researcher — Gathered sources",
      metadata: { agentRole: "researcher", status: "completed", resultSummary: "Gathered sources" },
    });

    // Wrap-up log entry.
    expect(result.logs.some((l) => l.message === "Workflow execution finished")).toBe(true);
    // CHAT tokens (7) are aggregated.
    expect(result.tokensUsed).toBe(7);
  });
});