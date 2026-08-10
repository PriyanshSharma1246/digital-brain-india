export type NodeType =
  | "CHAT"
  | "RAG"
  | "CONNECTOR"
  | "LLM"
  | "MEMORY"
  | "CONDITION"
  | "END"
  | "AGENT";

import type { AgentRole } from "@/lib/agents/orchestration";

/** Valid workflow statuses. */
export type WorkflowStatus = "draft" | "active" | "archived";

/** Valid workflow run statuses. */
export type RunStatus = "running" | "completed" | "failed" | "cancelled";

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  status?: string;
  /** Phase 13.1 — saved version number (1-based). */
  version?: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface WorkflowNode {
  id: string;
  workflowId?: string;
  name?: string | null;
  type: NodeType | string;
  positionX?: number;
  positionY?: number;
  configuration?: Record<string, unknown> | null;
}

export interface WorkflowEdge {
  id: string;
  workflowId?: string;
  sourceNode: string;
  targetNode: string;
  condition?: string | null;
}

export interface WorkflowContext {
  runId: string;
  workflowId: string;
  userId?: string;
  /** Input variables injected at run start (from WorkflowRun.input). */
  variables: Record<string, unknown>;
}

export type NodeOutput = {
  nodeId: string;
  success: boolean;
  output?: Record<string, unknown> | null;
  error?: string;
};

export interface ExecutionResult {
  runId: string;
  outputs: NodeOutput[];
  logs: { level: string; message: string; metadata?: Record<string, unknown> }[];
  tokensUsed?: number;
  executionTimeMs?: number;
  error?: string | null;
}

export type NodeHandler = {
  execute: (context: WorkflowContext, node: WorkflowNode, inputs: Record<string, unknown>[]) => Promise<NodeOutput>;
  validate?: (node: WorkflowNode) => boolean;
};

/**
 * Phase 12.3 — dashboard-compatible execution event log.
 *
 * Handlers that emit granular events (e.g. the multi-agent orchestrator) put
 * these into `NodeOutput.output.events`. The executor bridges them into the
 * run's `ExecutionResult.logs` stream, which the engine persists through the
 * existing `WorkflowExecutionLog` mechanism so the execution dashboard can
 * display per-phase activity (status, timestamps, duration, errors, role).
 */
export interface WorkflowEventLog {
  /** Severity — "error" when the underlying event failed, otherwise "info". */
  level: "info" | "error";
  /** Human-readable event summary. */
  message: string;
  /** Epoch-millisecond timestamp of the underlying event when available. */
  timestamp?: number;
  /** Structured metadata persisted alongside the log entry. */
  metadata: {
    nodeId: string;
    agentId?: string;
    agentRole?: string;
    eventType?: string;
    status?: string;
    resultSummary?: string;
    [key: string]: unknown;
  };
}

/** Configuration consumed by the CHAT handler. */
export interface ChatNodeConfig {
  /** The prompt/query to send to the LLM. Supports ${var} interpolation. */
  prompt: string;
  /** Optional agent id override (auto-routed when omitted). */
  agent?: string;
  /** Optional system prompt override (defaults to the agent's system prompt). */
  systemPrompt?: string;
  /** Model to use (optional, defaults to env or 'gemini-2.0-flash'). */
  model?: string;
  /** Sampling temperature. */
  temperature?: number;
  /** Maximum output tokens. */
  maxTokens?: number;
  /** Whether to perform RAG retrieval before generation. */
  useRAG?: boolean;
  /** Whether to inject live web search context. */
  useLiveSearch?: boolean;
  /** Optional file uploads to include in the prompt. */
  files?: unknown[];
}

/** Configuration consumed by the RAG handler. */
export interface RagNodeConfig {
  /** The search query. Supports ${var} interpolation. */
  query: string;
  /** Maximum number of chunks to return. */
  topK?: number;
  categories?: string[];
  state?: string;
  language?: string;
  ministry?: string;
  tags?: string[];
  publishedAfter?: string;
  publishedBefore?: string;
}

/** Configuration consumed by the CONNECTOR handler. */
export interface ConnectorNodeConfig {
  /** The connector id (e.g. "weather", "data-gov"). */
  connector: string;
  /** Optional search query. Supports ${var} interpolation. */
  query?: string;
  /** Optional parameter template map. Supports ${var} interpolation. */
  params?: Record<string, unknown>;
}

/** Configuration consumed by the LLM handler. */
export interface LlmNodeConfig {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

/** Configuration consumed by the MEMORY handler. */
export interface MemoryNodeConfig {
  /** "read" loads messages; "write" appends a message. */
  action: "read" | "write";
  /** Conversation id (falls back to runId or variables.conversationId). */
  conversationId?: string;
  /** Message content to store (required for "write"). Supports ${var} interpolation. */
  text?: string;
  /** Number of recent messages to return (for "read"). */
  limit?: number;
}

/** Configuration consumed by the CONDITION handler. */
export interface ConditionNodeConfig {
  /** A simple expression evaluated against node inputs. Format: ${field} <op> <value> */
  expression: string;
}

/** Configuration consumed by the END handler. */
export interface EndNodeConfig {
  /** Optional key under which the output is stored in the run's `output` field. */
  resultKey?: string;
  /** Template string describing the output (defaults to last upstream output). Supports ${var} interpolation. */
  template?: string;
}

/** Configuration consumed by the AGENT (orchestrator) handler. */
export interface AgentNodeConfig {
  /** The prompt/objective to send through the multi-agent pipeline. Supports ${var} interpolation. */
  prompt: string;
  /** Which orchestration role to run (full pipeline when "orchestrator"). */
  role?: AgentRole | "orchestrator";
  /** Model override for this orchestration run. */
  model?: string;
  /** Sampling temperature. */
  temperature?: number;
  /** Enable shared memory between orchestration steps. */
  memoryEnabled?: boolean;
  /** Tool ids this orchestration may invoke. */
  tools?: string[];
}

/**
 * Phase 13.1 — Workflow Versioning types.
 *
 * Workflows keep an append-only history of immutable snapshots
 * (WorkflowVersion rows). The snapshot stores `{ nodes, edges }` in the exact
 * backend shape the engine consumes, so a version can be restored or executed
 * without any schema translation.
 */

/** The immutable payload stored inside `WorkflowVersion.definition`. */
export interface VersionDefinitionSnapshot {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

/** A persisted WorkflowVersion snapshot (API / library surface). */
export interface WorkflowVersionRecord {
  id: string;
  workflowId: string;
  /** 1-based, unique per workflow, monotonically increasing. */
  version: number;
  name: string;
  description?: string | null;
  message?: string | null;
  definition: VersionDefinitionSnapshot;
  createdById?: string | null;
  createdAt: string;
}

/** A single node that changed between two versions (used by the diff API). */
export interface VersionNodeDiff {
  id: string;
  name: string | null;
  type: string;
  /** Structural change: "added" | "removed" | "modified". */
  kind: "added" | "removed" | "modified";
  /** Modified field names when kind === "modified". */
  changed?: string[];
}

/** A single edge that changed between two versions (used by the diff API). */
export interface VersionEdgeDiff {
  id: string;
  sourceNode: string;
  targetNode: string;
  kind: "added" | "removed" | "modified";
  changed?: string[];
}

/** Result of diffing two workflow definitions (from version N → M). */
export interface WorkflowVersionDiff {
  nodeCount: { from: number; to: number };
  edgeCount: { from: number; to: number };
  addedNodes: VersionNodeDiff[];
  removedNodes: VersionNodeDiff[];
  modifiedNodes: VersionNodeDiff[];
  addedEdges: VersionEdgeDiff[];
  removedEdges: VersionEdgeDiff[];
  modifiedEdges: VersionEdgeDiff[];
  /** True when nothing changed between the two versions. */
  isEmpty: boolean;
}
