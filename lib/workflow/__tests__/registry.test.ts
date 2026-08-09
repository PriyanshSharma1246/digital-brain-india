import workflowRegistry from "../registry";
import { agentHandler } from "../handlers/orchestratorHandler";
import { llmHandler } from "../handlers";

describe("Workflow registry", () => {
  test("has default node types registered", () => {
    const types = ["CHAT", "RAG", "CONNECTOR", "LLM", "MEMORY", "CONDITION", "END"];
    for (const t of types) {
      expect(workflowRegistry.has(t)).toBeTruthy();
    }
  });

  test("has AGENT node type registered", () => {
    expect(workflowRegistry.has("AGENT")).toBeTruthy();
  });

  test("AGENT resolves to orchestratorHandler", () => {
    expect(workflowRegistry.get("AGENT")).toBe(agentHandler);
  });

  test("LLM resolves to llmHandler", () => {
    expect(workflowRegistry.get("LLM")).toBe(llmHandler);
  });

  // Phase 12.3 — critical backward compatibility: LLM and AGENT stay separate
  // backend node types. An existing LLM node must keep executing through the
  // single model handler and must NOT route through the orchestrator.
  test("AGENT and LLM handlers are distinct implementations", () => {
    expect(agentHandler).not.toBe(llmHandler);
    expect(workflowRegistry.get("AGENT")).not.toBe(llmHandler);
    expect(workflowRegistry.get("LLM")).not.toBe(agentHandler);
  });

  test("LLM node does not invoke the orchestrator (backward compatibility)", () => {
    expect(workflowRegistry.get("LLM")).toBe(llmHandler);
    expect(workflowRegistry.get("LLM")?.execute).toBe(llmHandler.execute);
    expect(workflowRegistry.get("AGENT")?.execute).toBe(agentHandler.execute);
    expect(workflowRegistry.get("AGENT")?.execute).not.toBe(llmHandler.execute);
  });
});
