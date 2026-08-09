/**
 * Phase 12.3 — Multi-Agent Orchestration types.
 *
 * Foundation for upgrading the workflow system from single AI execution to
 * multi-agent collaboration. All agents are type-safe (no `any`).
 */

/** The five orchestration roles executed in a fixed pipeline. */
export type AgentRole =
  | "planner"
  | "researcher"
  | "executor"
  | "reviewer"
  | "responder";

/** Ordered pipeline executed by the orchestrator. */
export const AGENT_ROLE_ORDER: AgentRole[] = [
  "planner",
  "researcher",
  "executor",
  "reviewer",
  "responder",
];

/** Stable id for an agent (used in events / memory / hand-offs). */
export type AgentId = string;

/**
 * A single agent participating in orchestration. `instructions` is the system
 * prompt; `tools` may reference RAG or tool ids; `memoryEnabled` allows the
 * agent to read/write the shared run memory.
 */
export interface AgentDefinition {
  id: AgentId;
  /** Or "orchestrator" when the node should run the full pipeline. */
  role: AgentRole;
  name: string;
  instructions: string;
  model?: string;
  tools?: string[];
  memoryEnabled?: boolean;
}

/** A unit of work assigned to (or produced by) an agent. */
export interface AgentTask {
  id: string;
  role: AgentRole;
  /** The objective this task works toward. */
  objective: string;
  /** Context passed in from a previous agent (may be empty). */
  input?: string;
  createdAt: number;
}

/** A message exchanged between agents through the communication layer. */
export interface AgentMessage {
  id: string;
  from: AgentRole;
  to: AgentRole | "response";
  content: string;
  timestamp: number;
  kind: "agent" | "system" | "tool";
}

/** Event kind emitted by the execution layer (dashboard-log compatible). */
export type AgentEventType =
  | "AGENT_STARTED"
  | "AGENT_COMPLETED"
  | "AGENT_FAILED"
  | "AGENT_HANDOFF";

/** Event status value carried with each execution event. */
export type AgentEventStatus = "started" | "completed" | "failed";

/**
 * An execution event record. Shape is kept compatible with the execution
 * dashboard log metadata ({ agentId, role, timestamp, status, resultSummary }).
 */
export interface AgentExecutionEvent {
  agentId: string;
  role: AgentRole;
  timestamp: number;
  type: AgentEventType;
  status: AgentEventStatus;
  resultSummary?: string;
}

/** The outcome of one agent step. */
export interface AgentResult {
  stepId: string;
  role: AgentRole;
  success: boolean;
  /** The raw agent output text. */
  output?: string;
  /** Short human-readable summary of the result. */
  summary: string;
  error?: string;
  startedAt: number;
  finishedAt: number;
  events: AgentExecutionEvent[];
}

/** Overall outcome of a full orchestration run. */
export interface OrchestrationResult {
  success: boolean;
  /** Final user-facing answer (responder output or last successful agent). */
  result: string;
  summary: string;
  /** Every event emitted across all agents, in order. */
  events: AgentExecutionEvent[];
  /** Per-agent results in execution order. */
  agents: AgentResult[];
  /** The ordered plan produced by the planner (indexed, non-empty lines). */
  steps: string[];
  error?: string;
}
