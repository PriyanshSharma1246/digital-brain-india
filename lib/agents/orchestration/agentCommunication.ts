import type {
  AgentExecutionEvent,
  AgentEventStatus,
  AgentEventType,
  AgentMessage,
  AgentRole,
} from "./agentTypes";

/**
 * Phase 12.3 — Agent communication layer.
 *
 * Maintains the shared execution context for a run: an in-memory object for
 * intermediate agent results, a message bus for agent-to-agent hand-offs, and
 * an ordered event record. One AgentContext instance is created per
 * orchestration run and passed between agents.
 */

export class AgentContext {
  /** Shared, run-scoped memory of intermediate results. */
  private readonly memory: Record<string, unknown> = {};

  /** Ordered transcript of agent hand-off messages. */
  private messages: AgentMessage[] = [];

  /** Ordered execution events (AGENT_STARTED / COMPLETED / FAILED / HANDOFF). */
  private events: AgentExecutionEvent[] = [];

  constructor(private readonly runId?: string) {}

  /** The run id the context belongs to (when known). */
  getRunId(): string | undefined {
    return this.runId;
  }

  /** Stores an intermediate result under a key (e.g. the agent role). */
  setMemory(key: string, value: unknown): void {
    this.memory[key] = value;
  }

  /** Reads a value from the shared memory, or undefined when absent. */
  getMemory<T = unknown>(key: string): T | undefined {
    return this.memory[key] as T | undefined;
  }

  /** True when a value exists for the given key. */
  hasMemory(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.memory, key);
  }

  /** Snapshot of the full memory object (intermediate results). */
  getMemoryStore(): Record<string, unknown> {
    return { ...this.memory };
  }

  /**
   * Records a message between agents (a hand-off). Returns the created message
   * so callers can chain on its id.
   */
  sendMessage(
    from: AgentRole,
    to: AgentRole | "response",
    content: string,
    kind: AgentMessage["kind"] = "agent"
  ): AgentMessage {
    const message: AgentMessage = {
      id: `msg-${this.messages.length + 1}`,
      from,
      to,
      content,
      timestamp: Date.now(),
      kind,
    };
    this.messages.push(message);
    return message;
  }

  /** Returns the ordered message transcript. */
  getMessages(): AgentMessage[] {
    return [...this.messages];
  }

  /** Appends an execution event (dashboard-log compatible metadata). */
  logEvent(
    type: AgentEventType,
    agentId: string,
    role: AgentRole,
    status: AgentEventStatus,
    resultSummary?: string
  ): AgentExecutionEvent {
    const event: AgentExecutionEvent = {
      agentId,
      role,
      timestamp: Date.now(),
      type,
      status,
      ...(resultSummary ? { resultSummary } : {}),
    };
    this.events.push(event);
    return event;
  }

  /** Returns every event emitted so far, in order. */
  getEvents(): AgentExecutionEvent[] {
    return [...this.events];
  }
}
