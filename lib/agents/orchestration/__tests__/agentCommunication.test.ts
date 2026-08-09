import { AgentContext } from "../agentCommunication";

describe("Agent communication layer", () => {
  it("stores and retrieves intermediate results in the shared memory", () => {
    const ctx = new AgentContext("run-1");
    ctx.setMemory("planner", "plan text");
    expect(ctx.hasMemory("planner")).toBe(true);
    expect(ctx.getMemory<string>("planner")).toBe("plan text");
    expect(ctx.getMemoryStore()).toEqual({ planner: "plan text" });
    expect(ctx.getRunId()).toBe("run-1");
  });

  it("records hand-off messages between agents", () => {
    const ctx = new AgentContext();
    const msg = ctx.sendMessage("planner", "researcher", "research my plan");
    expect(msg.from).toBe("planner");
    expect(msg.to).toBe("researcher");
    expect(ctx.getMessages()).toHaveLength(1);
  });

  it("emits dashboard-compatible execution events in order", () => {
    const ctx = new AgentContext();
    ctx.logEvent("AGENT_STARTED", "agent-planner", "planner", "started");
    ctx.logEvent("AGENT_COMPLETED", "agent-planner", "planner", "completed", "summary");
    const events = ctx.getEvents();
    expect(events[0]).toMatchObject({
      agentId: "agent-planner",
      role: "planner",
      type: "AGENT_STARTED",
      status: "started",
    });
    expect(events[1]).toMatchObject({
      type: "AGENT_COMPLETED",
      status: "completed",
      resultSummary: "summary",
    });
  });
});
