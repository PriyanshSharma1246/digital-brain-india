import { callLLM, type LLMOptions } from "@/lib/ai/llm";
import { retrieveRelevantChunks } from "@/lib/ai/rag";
import { AgentContext } from "./agentCommunication";
import {
  AGENT_ROLE_ORDER,
  type AgentDefinition,
  type AgentExecutionEvent,
  type AgentResult,
  type AgentRole,
  type OrchestrationResult,
} from "./agentTypes";

/**
 * Phase 12.3 — Agent Orchestrator.
 *
 * Receives an objective and executes the agent pipeline:
 *
 *   Input → Planner → Researcher → Executor → Reviewer → Response
 *
 * Agents pass results through the shared AgentContext (memory + messages),
 * reuse the existing RAG / tool / memory infrastructure, and emit dashboard
 * compatible execution events. The LLM / RAG / tool calls are injectable so
 * the orchestrator is fully unit-testable without network access.
 */

/** Signature of the injectable LLM call (defaults to the shared provider). */
export type AgentLLMCall = (
  prompt: string,
  opts: { model?: string; temperature?: number; maxTokens?: number; systemPrompt?: string }
) => Promise<{ text: string; tokensUsed?: number }>;

/** Per-role foundation definitions (can be overridden per agent). */
export interface RoleDefaults {
  name: string;
  instructions: string;
}

export const ROLE_DEFAULTS: Record<AgentRole, RoleDefaults> = {
  planner: {
    name: "Planner",
    instructions:
      "You are the Planner agent. Break the objective into clear, ordered, actionable steps. Return only a concise numbered plan.",
  },
  researcher: {
    name: "Researcher",
    instructions:
      "You are the Researcher agent. Use the provided research findings to gather relevant, accurate information and evidence that supports the plan. Return findings with sources where possible.",
  },
  executor: {
    name: "Executor",
    instructions:
      "You are the Executor agent. Using the plan and research, produce the complete deliverable content in a clear, structured answer.",
  },
  reviewer: {
    name: "Reviewer",
    instructions:
      "You are the Reviewer agent. Validate the drafted output for accuracy, completeness, and safety. List any issues and required corrections, then give a corrected, final version.",
  },
  responder: {
    name: "Response",
    instructions:
      "You are the Response agent. Produce the final, polished, user-facing answer that directly addresses the original objective, incorporating all prior agent work.",
  },
};

export interface OrchestrationOptions {
  /** The objective / user prompt the pipeline works toward. */
  objective: string;
  runId?: string;
  /**
   * When set to a single AgentRole, only that agent runs (single-step mode).
   * Default / "orchestrator" runs the full pipeline.
   */
  role?: AgentRole | "orchestrator";
  /** Per-role overrides (instructions/model/tools/memoryEnabled). */
  agents?: Partial<Record<AgentRole, Partial<Omit<AgentDefinition, "id" | "role">>>>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  memoryEnabled?: boolean;
  tools?: string[];
  variables?: Record<string, unknown>;
  userId?: string;
  /** Override any of these to inject deterministic behavior (tests). */
  llm?: AgentLLMCall;
  rag?: (query: string) => Promise<string>;
  tool?: (toolId: string, input: string) => Promise<string>;
  onEvent?: (event: AgentExecutionEvent) => void;
}

/** Wraps the shared LLM provider with the narrower orchestrator signature. */
const defaultLLM: AgentLLMCall = async (prompt, opts) => {
  const result = await callLLM(prompt, opts as LLMOptions);
  return { text: result.text, tokensUsed: result.tokensUsed };
};

/** Default RAG retrieval: returns formatted chunk context for a query. */
async function defaultRag(query: string): Promise<string> {
  const chunks = await retrieveRelevantChunks(query, { topK: 5 });
  if (chunks.length === 0) return "";
  return chunks
    .map((c) => (c.documentTitle ? `[${c.documentTitle}] ${c.content}` : c.content))
    .join("\n");
}

function resolveDefinition(role: AgentRole, opts: OrchestrationOptions): AgentDefinition {
  const base = ROLE_DEFAULTS[role];
  const override = opts.agents?.[role];
  return {
    id: `agent-${role}`,
    role,
    name: override?.name ?? base.name,
    instructions: override?.instructions ?? base.instructions,
    model: override?.model ?? opts.model,
    tools: override?.tools ?? opts.tools,
    memoryEnabled: override?.memoryEnabled ?? opts.memoryEnabled,
  };
}

/** Extracts plan "steps" from planner output (non-empty lines). */
export function derivePlanSteps(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && /[a-zA-Z0-9]/.test(line))
    .slice(0, 12);
}

function short(text: string, max = 240): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}…`;
}

function emit(
  ctx: AgentContext,
  opts: OrchestrationOptions,
  type: AgentExecutionEvent["type"],
  agentId: string,
  role: AgentRole,
  status: AgentExecutionEvent["status"],
  summary?: string
): void {
  const event = ctx.logEvent(type, agentId, role, status, summary);
  opts.onEvent?.(event);
}

/**
 * Executes the agent pipeline for an objective.
 *
 * - Runs the full role order (or a single role in step mode).
 * - Threads the latest output through each agent's prompt (context passing).
 * - Persists every intermediate result in the shared memory object.
 * - Emits AGENT_STARTED / AGENT_COMPLETED / AGENT_FAILED / AGENT_HANDOFF.
 * - Stops on the first failure and reports it (never throws).
 */
export async function orchestrate(options: OrchestrationOptions): Promise<OrchestrationResult> {
  const ctx = new AgentContext(options.runId);
  const roles: AgentRole[] =
    options.role && options.role !== "orchestrator" ? [options.role] : AGENT_ROLE_ORDER;

  const llm = options.llm ?? defaultLLM;
  const agents: AgentResult[] = [];
  let previousOutput = "";
  let success = true;
  let firstError: string | undefined;
  let plannerOutput = "";

  for (const role of roles) {
    const def = resolveDefinition(role, options);
    const startedAt = Date.now();
    emit(ctx, options, "AGENT_STARTED", def.id, role, "started");

    try {
      // User prompt for this step: objective + plan + prior output + variables.
      const sections: string[] = [`Objective: ${options.objective || "(none provided)"}`];
      if (plannerOutput) {
        sections.push(
          `Plan:\n${derivePlanSteps(plannerOutput).map((s, i) => `${i + 1}. ${s}`).join("\n")}`
        );
      }
      if (previousOutput) sections.push(`Recent agent output:\n${previousOutput}`);
      if (options.variables && Object.keys(options.variables).length > 0) {
        sections.push(`Context variables:\n${JSON.stringify(options.variables)}`);
      }

      // RAG retrieval (researcher step, or when explicitly enabled).
      if (role === "researcher" || (def.tools?.includes("rag") ?? false)) {
        try {
          const ragContext = options.rag
            ? await options.rag(options.objective)
            : await defaultRag(options.objective);
          if (ragContext.trim()) sections.push(`Research findings:\n${ragContext}`);
        } catch {
          // RAG is best-effort; proceed without it.
        }
      }

      // Tool execution when the agent has tools enabled.
      if (options.tool && def.tools && def.tools.length > 0) {
        const toolId = def.tools[0];
        try {
          const toolOutput = await options.tool(toolId, options.objective);
          if (toolOutput.trim()) sections.push(`Tool (${toolId}) output:\n${toolOutput}`);
        } catch {
          // Tool failure is non-fatal for the step.
        }
      }

      // Read shared memory when enabled.
      if (def.memoryEnabled) {
        const store = ctx.getMemoryStore();
        if (Object.keys(store).length > 0) {
          sections.push(`Shared memory:\n${JSON.stringify(store)}`);
        }
      }

      const prompt = sections.join("\n\n");
      const result = await llm(prompt, {
        model: def.model,
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        systemPrompt: def.instructions,
      });

      const output = result.text ?? "";
      const finishedAt = Date.now();
      const summary = short(output);
      agents.push({
        stepId: `step-${role}`,
        role,
        success: true,
        output,
        summary,
        startedAt,
        finishedAt,
        events: ctx.getEvents(),
      });

      // Store intermediate result in shared memory.
      ctx.setMemory(role, output);
      if (role === "planner") plannerOutput = output;

      emit(ctx, options, "AGENT_COMPLETED", def.id, role, "completed", summary);
      if (roles.length > 1) {
        emit(ctx, options, "AGENT_HANDOFF", def.id, role, "completed", summary);
      }

      previousOutput = output;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const finishedAt = Date.now();
      agents.push({
        stepId: `step-${role}`,
        role,
        success: false,
        summary: message,
        error: message,
        startedAt,
        finishedAt,
        events: ctx.getEvents(),
      });
      emit(ctx, options, "AGENT_FAILED", def.id, role, "failed", message);
      if (!firstError) firstError = message;
      success = false;
      break;
    }
  }

  const lastSuccess = [...agents].reverse().find((a) => a.success);
  const result = lastSuccess?.output ?? "";
  const summary = lastSuccess?.summary ?? firstError ?? "No agent produced output.";

  // Planners produce an ordered, indexed task list.
  const steps = roles[0] === "planner" ? derivePlanSteps(plannerOutput) : [];

  return {
    success,
    result,
    summary,
    events: ctx.getEvents(),
    agents,
    steps,
    ...(firstError ? { error: firstError } : {}),
  };
}
