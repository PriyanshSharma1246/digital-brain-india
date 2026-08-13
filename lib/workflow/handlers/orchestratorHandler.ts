/**
 * Phase 12.3 — AGENT workflow node handler.
 *
 * Wires the existing multi-agent orchestrator into the Phase 11 workflow
 * engine. An AGENT node invokes `orchestrate()` with the node's
 * configuration, the workflow execution context, and the shared AI/RAG/tool
 * infrastructure. Orchestration events are bridged into the workflow
 * execution log stream so the dashboard can display agent pipeline activity.
 */

import { orchestrate, type OrchestrationOptions } from "@/lib/agents/orchestration";
import { callLLM } from "@/lib/ai/llm";
import { retrieveRelevantChunks } from "@/lib/ai/rag";
import { getTool } from "@/lib/tools";
import { logEvent, logError } from "@/lib/logger";
import type {
  NodeHandler,
  NodeOutput,
  WorkflowContext,
  WorkflowNode,
  AgentNodeConfig,
  WorkflowEventLog,
} from "../types";

function getConfig<T>(node: WorkflowNode): T {
  return (node.configuration ?? {}) as unknown as T;
}

function mergeInputs(inputs: Record<string, unknown>[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const inp of inputs) {
    if (inp && typeof inp === "object") {
      Object.assign(merged, inp);
    }
  }
  return merged;
}

function interpolate(template: string, data: Record<string, unknown>): string {
  return template.replace(/\$\{(\w+)\}/g, (_, key) => {
    const direct = data[key];
    if (direct !== undefined) return String(direct);
    const nested = data.output as Record<string, unknown> | undefined;
    const value = nested?.[key];
    if (value !== undefined) return String(value);
    const vars = data.variables as Record<string, unknown> | undefined;
    const varValue = vars?.[key];
    return varValue !== undefined ? String(varValue) : "";
  });
}

/**
 * Executes a tool by id and returns the tool's textual output.
 * Tool failures are non-fatal and return a descriptive string.
 */
async function executeToolById(toolId: string, input: string): Promise<string> {
  const tool = getTool(toolId);
  if (!tool) {
    return `Tool "${toolId}" not found`;
  }
  try {
    const result = await tool.execute(input);
    return result.success ? result.output : `Tool failed: ${result.output}`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return `Tool error: ${message}`;
  }
}

/**
 * Converts an agent execution event into a workflow log entry.
 * Skips AGENT_HANDOFF to avoid duplicate database rows.
 */
function eventToLog(
  event: Parameters<NonNullable<OrchestrationOptions["onEvent"]>>[0],
  nodeId: string
): WorkflowEventLog {
  const level = event.status === "failed" ? "error" : "info";
  const message = `${event.type}: ${event.role}${event.resultSummary ? ` — ${event.resultSummary}` : ""}`;
  return {
    level,
    message,
    timestamp: event.timestamp,
    metadata: {
      nodeId,
      agentId: event.agentId,
      agentRole: event.role,
      eventType: event.type,
      status: event.status,
      ...(event.resultSummary ? { resultSummary: event.resultSummary } : {}),
      // Persisted with the log row so the dashboard can derive per-phase
      // timestamps and durations without relying on the DB insert time.
      ...(event.timestamp != null ? { timestamp: event.timestamp } : {}),
    },
  };
}

export const agentHandler: NodeHandler = {
  validate(node: WorkflowNode): boolean {
    const cfg = getConfig<Partial<AgentNodeConfig>>(node);
    return typeof cfg.prompt === "string" && cfg.prompt.length > 0;
  },

  async execute(
    context: WorkflowContext,
    node: WorkflowNode,
    inputs: Record<string, unknown>[]
  ): Promise<NodeOutput> {
    try {
      const cfg = getConfig<AgentNodeConfig>(node);
      const merged = mergeInputs(inputs);
      merged.variables = context.variables;

      const prompt = interpolate(cfg.prompt, merged);

      // Phase 12.3 — collect orchestration events as dashboard-compatible log
      // entries. The executor bridges these into the persisted execution log
      // stream (AGENT_HANDOFF is skipped to avoid duplicate database rows).
      const eventLogs: WorkflowEventLog[] = [];

      const options: OrchestrationOptions = {
        objective: prompt,
        runId: context.runId,
        role: cfg.role,
        model: cfg.model,
        temperature: cfg.temperature,
        memoryEnabled: cfg.memoryEnabled,
        tools: cfg.tools,
        variables: context.variables,
        llm: async (prompt, opts) => {
          const result = await callLLM(prompt, {
            model: opts.model,
            temperature: opts.temperature,
            maxTokens: opts.maxTokens,
            systemPrompt: opts.systemPrompt,
          });
          return { text: result.text, tokensUsed: result.tokensUsed };
        },
        rag: async (query) => {
          const chunks = await retrieveRelevantChunks(query, { topK: 5 });
          if (chunks.length === 0) return "";
          return chunks
            .map((c) => (c.documentTitle ? `[${c.documentTitle}] ${c.content}` : c.content))
            .join("\n");
        },
        tool:
          cfg.tools && cfg.tools.length > 0
            ? async (toolId, input) => executeToolById(toolId, input)
            : undefined,
        onEvent: (event) => {
          if (event.type === "AGENT_HANDOFF") return;
          const log = eventToLog(event, node.id);
          eventLogs.push(log);
          logEvent(log.level, log.message, log.metadata);
        },
      };

      const result = await orchestrate(options);

      logEvent("info", "AGENT handler completed", {
        nodeId: node.id,
        success: result.success,
        agentCount: result.agents.length,
      });

      return {
        nodeId: node.id,
        success: result.success,
        output: {
          result: result.result,
          summary: result.summary,
          agents: result.agents.map((a) => ({
            stepId: a.stepId,
            role: a.role,
            success: a.success,
            summary: a.summary,
            error: a.error,
            startedAt: a.startedAt,
            finishedAt: a.finishedAt,
          })),
          steps: result.steps,
          // Dashboard-compatible orchestration phases (persisted via the
          // executor's event→log bridge).
          events: eventLogs,
        },
        ...(result.error ? { error: result.error } : {}),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logError("AGENT handler failed", { error: message, nodeId: node.id });
      return { nodeId: node.id, success: false, error: message };
    }
  },
};
