/**
 * Phase 11 — Workflow Executor.
 *
 * Executes a validated workflow definition by walking its node graph in
 * topological order. Each node's registered `NodeHandler` is invoked with
 * the accumulated upstream outputs.
 *
 * Phase 12.5 — CONDITION-aware execution + hard safety limits:
 *   - Edges may carry a `condition` expression; the executor only enters a
 *     node when at least one incoming edge is enabled (its source succeeded
 *     and any edge condition evaluated true). Root nodes always run. This is
 *     the "short-circuit" behaviour documented for CONDITION nodes.
 *   - A hard node-count and wall-clock limit guard against pathological
 *     definitions or hung handlers. On abort the run reports success:false.
 *   - The result carries an explicit `success` flag so callers can distinguish
 *     a clean run from an aborted (cycle / limit) execution.
 */
import { workflowRegistry } from "./registry";
import { logEvent, logError } from "@/lib/logger";
import { evaluateExpression } from "./condition";
import type {
  NodeOutput,
  WorkflowContext,
  WorkflowDefinition,
  WorkflowNode,
  WorkflowEdge,
} from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Phase 12.5 — default hard execution limits (overridable via env). */
const DEFAULT_MAX_NODES = 100;
const DEFAULT_MAX_EXECUTION_TIME_MS = 5 * 60 * 1000;

function resolveLimit(envValue: string | undefined, fallback: number): number {
  const n = Number(envValue);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Builds an adjacency list: sourceNode -> [edge]. */
function buildAdjacency(nodes: WorkflowNode[], edges: WorkflowEdge[]): Map<string, WorkflowEdge[]> {
  const adj = new Map<string, WorkflowEdge[]>();
  for (const node of nodes) adj.set(node.id, []);
  for (const edge of edges) {
    const list = adj.get(edge.sourceNode) ?? [];
    list.push(edge);
    adj.set(edge.sourceNode, list);
  }
  return adj;
}

/** Builds a reverse adjacency list: targetNode -> [edge]. */
function buildIncoming(nodes: WorkflowNode[], edges: WorkflowEdge[]): Map<string, WorkflowEdge[]> {
  const incoming = new Map<string, WorkflowEdge[]>();
  for (const node of nodes) incoming.set(node.id, []);
  for (const edge of edges) {
    const list = incoming.get(edge.targetNode) ?? [];
    list.push(edge);
    incoming.set(edge.targetNode, list);
  }
  return incoming;
}

/** Returns nodes reachable from start nodes (nodes with no incoming edges),
 *  in topological order. Also detects cycles. */
function topologicalSort(nodes: WorkflowNode[], edges: WorkflowEdge[]): { order: string[]; cycle: boolean } {
  // Compute in-degree for each node.
  const inDegree = new Map<string, number>();
  for (const node of nodes) inDegree.set(node.id, 0);
  for (const edge of edges) {
    inDegree.set(edge.targetNode, (inDegree.get(edge.targetNode) ?? 0) + 1);
  }

  const adj = buildAdjacency(nodes, edges);
  const queue: string[] = [];
  for (const node of nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0) queue.push(node.id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    for (const edge of adj.get(current) ?? []) {
      const newDeg = (inDegree.get(edge.targetNode) ?? 0) - 1;
      inDegree.set(edge.targetNode, newDeg);
      if (newDeg === 0) queue.push(edge.targetNode);
    }
  }

  const cycle = order.length < nodes.length;
  return { order, cycle };
}

/** Converts a node output into the input map consumed by downstream nodes. */
function buildInputMap(outputs: Map<string, NodeOutput>): Record<string, unknown> {
  const merged: any = {};
  for (const out of outputs.values()) {
    if (out.success && out.output) {
      Object.assign(merged, out.output);
    }
  }
  return merged;
}

/**
 * Phase 12.5 — evaluates an edge `condition` against the source node's output.
 * Invalid expressions are treated as "not met" (the branch is skipped) so a
 * malformed condition can never accidentally execute a gated branch.
 */
function edgeConditionIsMet(condition: string, sourceOutput: NodeOutput): boolean {
  const data = ((sourceOutput.output ?? {}) as Record<string, unknown>) ?? {};
  const evaluation = evaluateExpression(condition, data);
  if (!evaluation.valid) {
    logError("Invalid edge condition", { condition, nodeId: sourceOutput.nodeId });
  }
  return evaluation.result;
}

/**
 * Phase 12.3 — Event → workflow log bridge.
 *
 * Handlers may expose granular execution events (e.g. orchestration phases)
 * through `NodeOutput.output.events`. The executor converts them into the run's
 * execution log stream, which `lib/workflow/engine.ts` persists through the
 * existing `WorkflowExecutionLog` mechanism for the execution dashboard.
 */
function collectEventLogs(result: NodeOutput): {
  level: string;
  message: string;
  metadata?: Record<string, unknown>;
}[] {
  const raw = (result.output as Record<string, unknown> | undefined)?.events;
  if (!Array.isArray(raw)) return [];

  const logs: { level: string; message: string; metadata?: Record<string, unknown> }[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.message !== "string") continue;
    const level = e.level === "error" ? "error" : "info";
    logs.push({
      level,
      message: e.message,
      ...(e.metadata && typeof e.metadata === "object"
        ? { metadata: e.metadata as Record<string, unknown> }
        : {}),
    });
  }
  return logs;
}

export async function executeWorkflowDefinition(
  definition: WorkflowDefinition,
  context: WorkflowContext
): Promise<{
  outputs: NodeOutput[];
  logs: { level: string; message: string; metadata?: Record<string, unknown> }[];
  tokensUsed?: number;
  executionTimeMs?: number;
  /** Phase 12.5 — false when the run was aborted (cycle / hard limit). */
  success: boolean;
}> {
  const startTime = Date.now();
  const maxNodes = resolveLimit(process.env.WORKFLOW_MAX_NODES, DEFAULT_MAX_NODES);
  const maxTimeMs = resolveLimit(
    process.env.WORKFLOW_MAX_EXECUTION_TIME_MS,
    DEFAULT_MAX_EXECUTION_TIME_MS
  );

  const logs: { level: string; message: string; metadata?: Record<string, unknown> }[] = [];
  const outputs: NodeOutput[] = [];
  const nodeOutputs = new Map<string, NodeOutput>();
  let totalTokens = 0;

  const { order, cycle } = topologicalSort(definition.nodes, definition.edges);
  if (cycle) {
    logError("Workflow contains a cycle", { workflowId: definition.id });
    return {
      outputs,
      logs: [...logs, { level: "error", message: "Workflow contains a cycle" }],
      executionTimeMs: Date.now() - startTime,
      success: false,
    };
  }

  const nodeMap = new Map(definition.nodes.map((n) => [n.id, n]));
  const incoming = buildIncoming(definition.nodes, definition.edges);
  const inputs = new Map<string, Record<string, unknown>>();
  let executedCount = 0;
  let aborted = false;

  for (const nodeId of order) {
    if (aborted) break;
    const node = nodeMap.get(nodeId);
    if (!node) continue;

    // Phase 12.5 — CONDITION-aware gating. A node runs only when it is a root
    // (no incoming edges) or at least one incoming edge is enabled. An edge is
    // enabled when its source was executed (produced an output) and any edge
    // `condition` evaluated to true. A source that skipped (condition not met)
    // produces no output and disables its downstream edges; a source that ran
    // but failed still lets the branch continue, matching the historical
    // "continue other branches" behaviour (only the failed node's output is
    // excluded from the merged inputs). Skipped nodes stay PENDING on the
    // dashboard timeline.
    const incomingEdges = incoming.get(nodeId) ?? [];
    if (incomingEdges.length > 0) {
      const enabled = incomingEdges.some((edge) => {
        const sourceOutput = nodeOutputs.get(edge.sourceNode);
        if (!sourceOutput) return false;
        const condition = edge.condition?.trim() ?? "";
        if (!condition) return true;
        return edgeConditionIsMet(condition, sourceOutput);
      });
      if (!enabled) continue;
    }

    // Phase 12.5 — hard limits: protect against pathological graph sizes and
    // hung handlers. Aborts are reported as failed runs by the engine.
    if (executedCount >= maxNodes) {
      const msg = `Workflow execution aborted: node limit (${maxNodes}) exceeded`;
      logError(msg, { workflowId: definition.id });
      logs.push({ level: "error", message: msg });
      aborted = true;
      break;
    }
    if (Date.now() - startTime > maxTimeMs) {
      const msg = `Workflow execution aborted: time limit (${maxTimeMs}ms) exceeded`;
      logError(msg, { workflowId: definition.id });
      logs.push({ level: "error", message: msg });
      aborted = true;
      break;
    }
    executedCount++;

    const input = buildInputMap(nodeOutputs);
    inputs.set(nodeId, input);

    const handler = workflowRegistry.get(node.type);
    if (!handler) {
      const msg = `No handler registered for node type ${node.type}`;
      logError(msg, { nodeId, type: node.type });
      outputs.push({ nodeId, success: false, error: msg });
      logs.push({ level: "error", message: msg, metadata: { nodeId, type: node.type } });
      continue;
    }

    try {
      logEvent("info", `Executing node ${nodeId} (${node.type})`);
      const result = await handler.execute(context, node, input ? [input] : []);
      outputs.push(result);
      nodeOutputs.set(nodeId, result);

      // Phase 12.3 — events exposed by the handler (e.g. orchestration phases)
      // become the node's execution log entries so the dashboard can display
      // per-agent activity. Nodes without events keep the generic log line.
      const eventLogs = collectEventLogs(result);
      if (eventLogs.length > 0) {
        const hasErrorEvent = eventLogs.some((l) => l.level === "error");
        for (const ev of eventLogs) logs.push(ev);
        if (!result.success && !hasErrorEvent) {
          logs.push({
            level: "error",
            message: `Node ${nodeId} failed`,
            metadata: { nodeId, success: false },
          });
        }
      } else {
        logs.push({
          level: result.success ? "info" : "error",
          message: result.success ? `Node ${nodeId} completed` : `Node ${nodeId} failed`,
          metadata: { nodeId, success: result.success },
        });
      }

      if (result.output?.tokensUsed) {
        totalTokens += Number(result.output.tokensUsed);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logError(`Execution failed for node ${nodeId}`, { nodeId, error: message });
      outputs.push({ nodeId, success: false, error: message });
      logs.push({ level: "error", message: `Execution failed for node ${nodeId}`, metadata: { nodeId, error: message } });
    }
  }

  const executionTimeMs = Date.now() - startTime;

  if (aborted) {
    return { outputs, logs, tokensUsed: totalTokens, executionTimeMs, success: false };
  }

  logs.push({ level: "info", message: "Workflow execution finished", metadata: { runId: context.runId, executionTimeMs } });

  return { outputs, logs, tokensUsed: totalTokens, executionTimeMs, success: true };
}

