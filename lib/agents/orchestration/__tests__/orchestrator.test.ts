import { orchestrate, derivePlanSteps } from "../orchestrator";

describe("orchestrator", () => {
  it("derivePlanSteps extracts non-empty lines", () => {
    const steps = derivePlanSteps("1. Do A\n\n2. Do B\n3.\n");
    expect(steps).toEqual(["1. Do A", "2. Do B", "3."]);
  });

  it("runs the full pipeline and returns a successful result", async () => {
    const outputs: Record<string, string> = {
      planner: "1. Research\n2. Draft\n3. Review",
      researcher: "Research findings",
      executor: "Draft answer",
      reviewer: "Reviewed answer",
      responder: "Final polished answer",
    };

    const result = await orchestrate({
      objective: "Hello",
      llm: async (prompt, opts) => {
        const role = opts.systemPrompt?.includes("Planner")
          ? "planner"
          : opts.systemPrompt?.includes("Researcher")
            ? "researcher"
            : opts.systemPrompt?.includes("Executor")
              ? "executor"
              : opts.systemPrompt?.includes("Reviewer")
                ? "reviewer"
                : "responder";
        return { text: outputs[role] };
      },
      rag: async () => "RAG context",
      tool: async () => "Tool output",
      onEvent: () => {},
    });

    expect(result.success).toBe(true);
    expect(result.result).toBe("Final polished answer");
    expect(result.steps).toEqual(["1. Research", "2. Draft", "3. Review"]);
    expect(result.agents).toHaveLength(5);
    expect(result.events.filter((e) => e.type === "AGENT_STARTED")).toHaveLength(5);
    expect(result.events.filter((e) => e.type === "AGENT_COMPLETED")).toHaveLength(5);
    expect(result.events.filter((e) => e.type === "AGENT_HANDOFF")).toHaveLength(5);
    expect(result.events.filter((e) => e.type === "AGENT_FAILED")).toHaveLength(0);
  });

  it("stops on first failure and reports the error", async () => {
    const result = await orchestrate({
      objective: "Hello",
      llm: async (_prompt, opts) => {
        if (opts.systemPrompt?.includes("Researcher")) {
          throw new Error("RAG failed");
        }
        return { text: "ok" };
      },
      rag: async () => "",
      onEvent: () => {},
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe("RAG failed");
    expect(result.agents.length).toBe(2);
    expect(result.agents[0].success).toBe(true);
    expect(result.agents[0].summary).toBe("ok");
    expect(result.agents[1].success).toBe(false);
    expect(result.agents[1].error).toBe("RAG failed");
  });

  it("passes context between agents (previous output included)", async () => {
    const prompts: string[] = [];
    const result = await orchestrate({
      objective: "Hello",
      role: "executor",
      llm: async (prompt) => {
        prompts.push(prompt);
        return { text: "executed" };
      },
      rag: async () => "",
      onEvent: () => {},
    });

    expect(result.success).toBe(true);
    expect(result.result).toBe("executed");
    expect(prompts[0]).toContain("Objective: Hello");
  });

  it("supports single-step mode when role is provided", async () => {
    const result = await orchestrate({
      objective: "Hello",
      role: "reviewer",
      llm: async () => ({ text: "reviewed" }),
      rag: async () => "",
      onEvent: () => {},
    });

    expect(result.success).toBe(true);
    expect(result.result).toBe("reviewed");
    expect(result.agents).toHaveLength(1);
    expect(result.agents[0].role).toBe("reviewer");
    expect(result.events.filter((e) => e.type === "AGENT_HANDOFF")).toHaveLength(0);
  });

  it("handles LLM returning empty text gracefully", async () => {
    const result = await orchestrate({
      objective: "Hello",
      role: "responder",
      llm: async () => ({ text: "   " }),
      rag: async () => "",
      onEvent: () => {},
    });

    expect(result.success).toBe(true);
    expect(result.result).toBe("   ");
  });
});
