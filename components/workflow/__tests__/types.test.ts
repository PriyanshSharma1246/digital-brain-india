/**
 * Phase 12.3 — visual workflow builder node mapping tests.
 *
 * Verifies the serialization contract between the canvas and the backend:
 *   - new multi-agent nodes serialize as AGENT (never LLM)
 *   - existing saved LLM nodes keep serializing/loading as LLM
 *   - the AGENT configuration carries role/model/temperature/memoryEnabled/
 *     tools/prompt with the exact keys the orchestratorHandler expects
 */
import type { Node as RFNode } from "reactflow";
import {
  BACKEND_TYPE,
  UI_TYPE,
  defaultNodeData,
  fromBackendNode,
  toBackendConfig,
  toBackendNodes,
  type BackendNode,
  type WorkflowNodeData,
} from "../types";

/** Builds a minimal canvas node from builder data (position defaults to origin). */
function makeCanvasNode(id: string, data: WorkflowNodeData, type = "agent"): RFNode {
  return {
    id,
    type,
    position: { x: 15, y: 25 },
    data,
  } as unknown as RFNode;
}

describe("workflow builder node mapping (Phase 12.3)", () => {
  test("new agent nodes serialize as AGENT", () => {
    expect(BACKEND_TYPE.agent).toBe("AGENT");
    const serialized = toBackendNodes([makeCanvasNode("a1", defaultNodeData("agent"))]);
    expect(serialized[0].id).toBe("a1");
    expect(serialized[0].type).toBe("AGENT");
  });

  test("AGENT serialized config carries all multi-agent fields", () => {
    const data: WorkflowNodeData = {
      label: "Agent",
      nodeType: "agent",
      prompt: "Do something",
      role: "executor",
      model: "gemini-2.0-flash",
      temperature: 0.4,
      memoryEnabled: true,
      tools: ["weather", "calculator"],
    };
    const cfg = toBackendConfig(data);
    expect(cfg.prompt).toBe("Do something");
    // Field name must match AgentNodeConfig.role consumed by the handler.
    expect(cfg.role).toBe("executor");
    expect(cfg.agentRole).toBeUndefined();
    expect(cfg.model).toBe("gemini-2.0-flash");
    expect(cfg.temperature).toBe(0.4);
    expect(cfg.memoryEnabled).toBe(true);
    expect(cfg.tools).toEqual(["weather", "calculator"]);
  });

  test("orchestrator pipeline role serializes through the config", () => {
    const cfg = toBackendConfig({
      label: "Agent",
      nodeType: "agent",
      prompt: "Run everything",
      role: "orchestrator",
    });
    expect(cfg.role).toBe("orchestrator");
  });

  test("AGENT backend nodes load back into the agent UI representation", () => {
    const backend: BackendNode = {
      id: "a1",
      type: "AGENT",
      name: "Agent",
      positionX: 10,
      positionY: 20,
      configuration: { prompt: "Hi", role: "reviewer", memoryEnabled: true },
    };
    const node = fromBackendNode(backend);
    const data = node.data as WorkflowNodeData;
    expect(node.id).toBe("a1");
    expect(data.nodeType).toBe("agent");
    expect(data.backendType).toBe("AGENT");
    expect(data.role).toBe("reviewer");
    expect(data.memoryEnabled).toBe(true);
  });

  test("existing LLM backend nodes keep their LLM type on round-trip", () => {
    const backend: BackendNode = {
      id: "l1",
      type: "LLM",
      name: "Legacy",
      positionX: 0,
      positionY: 0,
      configuration: { prompt: "Summarize", temperature: 0.7 },
    };
    const loaded = fromBackendNode(backend);
    const data = loaded.data as WorkflowNodeData;
    expect(UI_TYPE.LLM).toBe("agent");
    expect(UI_TYPE.AGENT).toBe("agent");
    expect(data.nodeType).toBe("agent");
    expect(data.backendType).toBe("LLM");
    expect(data.role).toBeUndefined();

    // Saving must preserve LLM — never auto-convert old nodes into AGENT.
    const saved = toBackendNodes([makeCanvasNode("l1", data)]);
    expect(saved[0].type).toBe("LLM");
  });

  test("new agent nodes never fall back to LLM without a preserved backend type", () => {
    const data = defaultNodeData("agent");
    const saved = toBackendNodes([makeCanvasNode("n1", data)]);
    expect(saved[0].type).toBe("AGENT");
  });

  test("legacy agentRole config key still loads for forward compatibility", () => {
    const backend: BackendNode = {
      id: "a1",
      type: "AGENT",
      name: "Agent",
      positionX: 0,
      positionY: 0,
      configuration: { prompt: "Hi", agentRole: "planner" },
    };
    const data = fromBackendNode(backend).data as WorkflowNodeData;
    expect(data.role).toBe("planner");
  });
});