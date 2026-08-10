/**
 * Phase 12.2 — Workflow Execution Dashboard shared types + helpers.
 *
 * Data shapes mirror the existing backend:
 *   GET /api/workflows/[id]        -> { success, workflow: { id, name, nodes, edges } }
 *   GET /api/workflows/[id]/run    -> { success, runs: WorkflowRun[] }       (history)
 *   GET /api/workflows/[id]/run?runId=  -> { success, run: WorkflowRun }     (details + logs)
 *   POST /api/workflows/[id]/run   -> { success, result: { runId, outputs, output, ... } }
 *
 * No `any` is used; all types are strict.
 */

/** Canonical run status as shown in the UI (normalized from the backend value). */
export type RunStatus = "RUNNING" | "COMPLETED" | "FAILED" | "PENDING";

/** Execution step status. */
export type StepStatus = "RUNNING" | "COMPLETED" | "FAILED" | "PENDING";

/** Log severity level. */
export type LogLevel = "info" | "warn" | "error" | "debug";

/** A persisted workflow execution (WorkflowRun model). */
export interface WorkflowRun {
      id: string;
  workflowId: string;
  /** Workflow definition version this run was executed against (Phase 13.1). */
  version?: number;
  /** Phase 13.2 — what triggered this run. */
  trigger?: string;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string | null;
  input?: unknown;
  output?: unknown;
  tokensUsed?: number;
  executionTime?: number | null;
  error?: string | null;
  logs: ExecutionLog[];
}

/** A single node execution step shown on the timeline. */
export interface ExecutionStep {
  id: string;
  nodeId: string;
  name: string;
  type: string;
  status: StepStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
  /** Duration in milliseconds when derivable, otherwise null. */
  duration?: number | null;
  error?: string | null;
  /** Phase 12.3 — optional orchestration role for expanded agent steps. */
  agentRole?: string;
  /** Phase 12.3 — optional agent id from orchestration events. */
  agentId?: string;
  /** Phase 12.3 — result summary carried by the latest orchestration event. */
  summary?: string;
}

/** A single execution log entry (WorkflowExecutionLog model). */
export interface ExecutionLog {
  id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  metadata?: Record<string, unknown> | null;
}

/** Minimal node info needed to render the timeline for a workflow. */
export interface RunNodeMeta {
  id: string;
  name?: string | null;
  type: string;
}

/** Maps a backend status string to the canonical UI status. */
export function normalizeStatus(raw: string | null | undefined): RunStatus {
  switch ((raw ?? "").toLowerCase()) {
    case "running":
      return "RUNNING";
    case "completed":
    case "success":
    case "succeeded":
      return "COMPLETED";
    case "failed":
    case "error":
    case "cancelled":
    case "canceled":
      return "FAILED";
    default:
      return "PENDING";
  }
}

/** Maps a raw log level to the canonical type. */
export function normalizeLevel(raw: string | null | undefined): LogLevel {
  switch ((raw ?? "").toLowerCase()) {
    case "warn":
    case "warning":
      return "warn";
    case "error":
      return "error";
    case "debug":
      return "debug";
    default:
      return "info";
  }
}

/** Human-friendly label for a backend node type. */
export const NODE_TYPE_LABEL: Record<string, string> = {
  CHAT: "Trigger",
  LLM: "AI Agent",
  AGENT: "Multi-Agent",
  RAG: "RAG",
  CONNECTOR: "Tool",
  END: "Output",
  MEMORY: "Memory",
  CONDITION: "Condition",
};

export function displayNodeType(type: string | null | undefined): string {
  return NODE_TYPE_LABEL[type ?? ""] ?? type ?? "Node";
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || Number.isNaN(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${m}m ${rem}s`;
}

function msBetween(a: number, b: number): number | null {
  return Math.max(0, b - a);
}

/**
 * Resolves the epoch-millisecond timestamp of a log entry. Orchestration
 * events carry their own `metadata.timestamp` (ms since epoch); regular
 * workflow logs fall back to the persisted `timestamp` column.
 */
function logTime(log: ExecutionLog): number | null {
  const meta = log.metadata?.timestamp;
  if (typeof meta === "number" && !Number.isNaN(meta)) return meta;
  const parsed = new Date(log.timestamp).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

/** Converts an epoch-millisecond value to an ISO string for display. */
function toIso(ms: number | null): string | null {
  if (ms == null || Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

/**
 * Derives ordered execution steps for the timeline from a run's logs plus the
 * workflow's node metadata. Steps without any log entry are marked PENDING.
 * Status for a node with an error log is FAILED (carrying the error message).
 *
 * Phase 12.3 — AGENT nodes are expanded into one step per orchestration role
 * when logs carry `agentRole` metadata.
 */
export function deriveSteps(run: WorkflowRun | null, nodes: RunNodeMeta[]): ExecutionStep[] {
  if (!run || nodes.length === 0) return [];

  // Group logs by (nodeId, agentRole) when agentRole is present.
  const groups = new Map<string, { logs: ExecutionLog[]; nodeId: string; agentRole?: string }>();

  for (const log of run.logs ?? []) {
    const nodeId = log.metadata?.nodeId;
    if (typeof nodeId !== "string" || nodeId.length === 0) continue;

    const agentRole = typeof log.metadata?.agentRole === "string" ? log.metadata.agentRole : undefined;
    const key = agentRole ? `${nodeId}:${agentRole}` : nodeId;

    const entry = groups.get(key) ?? { logs: [] as ExecutionLog[], nodeId, agentRole };
    entry.logs.push(log);
    groups.set(key, entry);
  }

  const steps: ExecutionStep[] = [];

  for (const node of nodes) {
    const nodeGroups = Array.from(groups.values()).filter((g) => g.nodeId === node.id);

    if (nodeGroups.length === 0) {
      steps.push({
        id: node.id,
        nodeId: node.id,
        name: node.name || node.id,
        type: displayNodeType(node.type),
        status: "PENDING",
        startedAt: null,
        finishedAt: null,
        duration: null,
        error: null,
      });
      continue;
    }

    for (const group of nodeGroups) {
      const logs = group.logs;
      const times = logs.map(logTime).filter((t): t is number => t !== null);
      const startedAtMs = times[0] ?? null;
      const finishedAtMs = times.length > 1 ? times[times.length - 1] ?? startedAtMs : times[0] ?? null;
      const failLog = logs.find((l) => l.level === "error" || l.level === "warn");
      const status: StepStatus = failLog ? "FAILED" : "COMPLETED";
      // The latest event's result summary (e.g. the agent's short output).
      const lastSummary = [...logs]
        .reverse()
        .map((l) => l.metadata?.resultSummary)
        .find((v): v is string => typeof v === "string" && v.length > 0);

      steps.push({
        id: group.agentRole ? `${node.id}-${group.agentRole}` : node.id,
        nodeId: node.id,
        name: group.agentRole
          ? `${NODE_TYPE_LABEL["AGENT"] ?? "Agent"}: ${group.agentRole}`
          : node.name || node.id,
        type: group.agentRole ? "AGENT" : displayNodeType(node.type),
        status,
        startedAt: toIso(startedAtMs),
        finishedAt: toIso(finishedAtMs),
        duration:
          startedAtMs != null && finishedAtMs != null ? msBetween(startedAtMs, finishedAtMs) : null,
        error: failLog?.message ?? null,
        agentRole: group.agentRole,
        agentId: (logs[0]?.metadata?.agentId as string | undefined) ?? group.agentRole,
        summary: lastSummary,
      });
    }
  }

  return steps;
}
