import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { GoogleGenAI, ApiError, GenerateContentResponse } from "@google/genai";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { createId } from "@/lib/chatStorage";
import {
  encodeConversationMeta,
  encodeMessageEntry,
  getConversationFiles,
} from "@/lib/chatPersistence";
import { buildChatPrompt, buildMultiAgentChatPrompt, type ConversationHistoryMessage } from "@/lib/ai/promptBuilder";
import type { RetrievedChunk } from "@/lib/ai/search";
import { getAgent, type AgentId } from "@/lib/agents";
import { buildMultimodalPrompt, parseImageAttachment } from "@/lib/multimodal";
import { sanitizeTextInput } from "@/lib/sanitize";
import { logError } from "@/lib/logger";
import { addMessage, listMessages } from "@/lib/conversations";
import {
  planQuery,
  executePlan,
  executeSingleAgent,
  synthesize,
} from "@/lib/planner";
import type { AgentExecutionContext, AgentResult } from "@/lib/planner";
import { executeConnectors } from "@/lib/connectors/router";
import type { ConnectorResult } from "@/lib/connectors/types";
import { parseEnvNumber, createQuotaTracker, reserveGeminiCall, type QuotaTracker, getPacificDayKey } from "@/lib/ai/llm";
import { isRateLimited } from "@/lib/rateLimit";

/**
 * Extracts a human-readable error message from a thrown value.
 * Handles the SDK's ApiError (which carries an HTTP status) and generic Errors.
 */
function extractApiError(error: unknown): string {
  if (error instanceof ApiError) {
    return `Gemini API Error (status ${error.status}): ${error.message}`;
  }
  if (error instanceof Error) {
    return `Gemini API Error: ${error.message}`;
  }
  return `Gemini API Error: ${String(error)}`;
}

/**
 * Loads the most recent conversation history for prompt assembly.
 *
 * Uses the Phase 4 conversation service (lib/conversations.ts) to fetch the
 * latest messages in chronological order. Error messages are excluded, and
 * only the newest `limit` messages are kept to stay within the model's
 * context window. If history cannot be loaded, an empty array is returned so
 * the chat continues normally (per the error-handling requirement).
 */
async function loadRecentHistory(
  userId: string,
  conversationId: string,
  limit = 20
): Promise<ConversationHistoryMessage[]> {
  try {
    // Fetch the last page of messages (newest first via offset pagination).
    // We request a large page size and then slice the newest `limit` messages
    // to keep the prompt compact.
    const page = await listMessages(userId, conversationId, {
      page: 1,
      pageSize: Math.max(limit, 50),
    });
    if (!page) return [];

    return page.messages
      .filter((message) => !message.isError)
      .slice(-limit)
      .map((message) => ({
        role: message.role,
        content: message.content,
      }));
  } catch (error) {
    logError("Failed to load conversation history", {
      userId,
      conversationId,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

export async function POST(req: Request) {
  try {
    // 0. Rate-limit chat requests per client IP (defensive; the endpoint is
    // also authenticated, this guards against heavy automated usage).
    const clientIp = (
      req.headers.get("x-forwarded-for") ??
      req.headers.get("x-real-ip") ??
      "unknown"
    )
      .split(",")[0]
      .trim();
    if (isRateLimited(`chat:${clientIp}`, 60, 60_000)) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Please slow down and try again." },
        { status: 429 }
      );
    }

    // 1. Check API Key
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("API Key Loaded: false - GEMINI_API_KEY is missing in environment.");
      return NextResponse.json(
        { success: false, error: "Server Configuration Error: API key missing." },
        { status: 500 }
      );
    }

    // 2. Configure quota tracker (dev budget 15/day, RPM 5/min, Pacific timezone)
    const dailyBudget = parseEnvNumber("GEMINI_DAILY_BUDGET", 15, 1);
    const rpmLimit = parseEnvNumber("GEMINI_RPM_LIMIT", 5, 1);
    const quotaDeps = {
      now: () => Date.now(),
      getDayKey: (timestamp: number) => getPacificDayKey(timestamp),
    };
    const quotaTracker: QuotaTracker = createQuotaTracker(quotaDeps, dailyBudget, rpmLimit);

// Build a fallback reply that includes the retrieved RAG chunks (citations)
// so the user still gets useful information when Gemini quota is exhausted.
function buildFallbackReply(retrievedChunks: RetrievedChunk[]): string {
  if (retrievedChunks.length > 0) {
    const chunksText = retrievedChunks
      .slice(0, 3) // top 3 chunks
      .map((chunk, i) => {
        const citation = `[${i + 1}] Source: ${chunk.source} | ${chunk.documentTitle} (${chunk.category})`;
        return `${citation}\n${chunk.content}`;
      })
      .join("\n\n---\n\n");
    return `Gemini daily request budget exhausted. Showing available knowledge:\n\n${chunksText}\n\n---\n\nFor more information, please try again later when the quota resets.`;
  }
  return `Gemini daily request budget exhausted. Please try again later when the quota resets.`;
}

// Validate the API key format. Google AI Studio Gemini API keys start with
    // either "AIza" (legacy format, ~39 characters) or "AQ." (new format).
    if (!/^(AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z_-]{10,})$/.test(apiKey)) {
      console.error(
        "API Key Loaded: true but INVALID FORMAT. " +
        "Gemini API keys must start with 'AIza' or 'AQ.'. " +
        "Current key starts with: " + apiKey.slice(0, 4) + "..."
      );
      return NextResponse.json(
        {
          success: false,
          error:
            "Server Configuration Error: GEMINI_API_KEY has an invalid format. " +
            "Get a valid key from https://aistudio.google.com/apikey (it should start with 'AIza' or 'AQ.').",
        },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    // 2. Auth Check
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { message, conversationId, conversationTitle, agent, image } = await req.json();
    const incomingMessage = sanitizeTextInput(typeof message === "string" ? message : "", { maxLength: 4000 });
    const hasImage = Boolean(
      typeof image === "string" && image.startsWith("data:image/")
    );

    if (!incomingMessage.trim() && !hasImage) {
      return NextResponse.json(
        { success: false, error: "Message is required" },
        { status: 400 }
      );
    }

    const conversation =
      typeof conversationId === "string" && conversationId
        ? conversationId
        : `conv:${createId()}`;

    const encodedMessage =
      conversationTitle && conversationTitle !== "New chat"
        ? encodeConversationMeta(conversation, conversationTitle, incomingMessage || "[Image attached]")
        : encodeMessageEntry(conversation, incomingMessage || "[Image attached]");

    // Phase 8 — Planner. The planner analyzes the query and decides which
    // agents should run, and whether they run in parallel or sequentially.
    // When the client explicitly overrides the agent, the planner uses the
    // single-agent fast path (backward compatible with Phase 6).
    const manualAgent = typeof agent === "string" && agent ? (agent as AgentId) : null;
    const plan = planQuery(incomingMessage, { manualAgent });

    // Load shared context for all agents.
    const fileEntries = await getConversationFiles(session.user.id, conversation);
    const fileContext = fileEntries
      .map((entry) => `File: ${entry.fileName}\n${entry.text}`)
      .join("\n\n---\n\n");

    // Load recent conversation history (Phase 4). If it fails, the chat
    // continues normally with an empty history (see loadRecentHistory).
    const conversationHistory = await loadRecentHistory(
      session.user.id,
      conversation,
      20
    );

    const imagePayload = parseImageAttachment(image);

    const agentContext: AgentExecutionContext = {
      message: incomingMessage,
      conversationHistory,
      fileContext,
      liveContext: "",
      imagePayload,
    };

    // Phase 8 — Executor. Run all selected agents. Single-agent plans use
    // the existing optimized flow (executeSingleAgent). Multi-agent plans
    // run in parallel via Promise.all() inside executePlan.
    let agentResults: AgentResult[];
    if (plan.isSingleAgent) {
      const singleResult = await executeSingleAgent(plan.agents[0].agentId, agentContext);
      agentResults = [singleResult];
    } else {
      const execution = await executePlan(plan, agentContext);
      agentResults = execution.agentResults;
    }

    // Phase 10 — Connector Router. Run selected government data connectors
    // after agents execute but before RAG. Results are passed to both the
    // single-agent prompt builder and the multi-agent synthesizer so the
    // model sees live data before the knowledge base.
    let connectorResults: ConnectorResult[] = [];
    try {
      const participatingAgentIds = plan.agents.map((task) => task.agentId);
      connectorResults = await executeConnectors(participatingAgentIds, incomingMessage);
    } catch {
      // Connectors must never break the chat pipeline.
    }

    // Phase 8 — Synthesizer. Combine all agent outputs into one final prompt.
    // The synthesizer deduplicates RAG chunks, merges tool results, and
    // preserves citations.
    const synthesizerOutput = synthesize({
      query: incomingMessage,
      plan,
      agentResults,
      conversationHistory,
      fileContext,
      connectorResults,
    });

    // Build the final prompt. Multi-agent plans use the synthesizer prompt;
    // single-agent plans use the existing optimized prompt builder for full
    // backward compatibility.
    let prompt: string;
    let ragUsed: boolean;
    let retrievedChunks: RetrievedChunk[] = [];
    let usedToolId: string | null = null;
    let usedToolLabel: string | null = null;

    if (plan.isSingleAgent) {
      const agentDefinition = getAgent(plan.agents[0].agentId);
      const singleResult = agentResults[0];
      retrievedChunks = singleResult?.retrievedChunks ?? [];
      usedToolId = singleResult?.usedToolId ?? null;
      usedToolLabel = singleResult?.toolResult?.metadata?.label ?? null;

      const built = buildChatPrompt({
        agent: agentDefinition,
        message: incomingMessage,
        retrievedChunks,
        liveContext: singleResult?.liveContext ?? "",
        fileContext,
        conversationHistory,
        toolResult: singleResult?.toolResult ?? null,
        connectorResults,
      });
      prompt = built.prompt;
      ragUsed = built.ragUsed;
    } else {
      const built = buildMultiAgentChatPrompt(synthesizerOutput);
      prompt = built.prompt;
      ragUsed = built.ragUsed;
      retrievedChunks = agentResults.flatMap((result) => result.retrievedChunks);
      const successfulTools = agentResults
        .filter((result) => result.toolResult?.success)
        .map((result) => result.toolResult!);
      usedToolId = successfulTools[0]?.toolId ?? null;
      usedToolLabel = successfulTools[0]?.metadata?.label ?? null;
    }

    const multimodalPayload = buildMultimodalPrompt(
      prompt,
      imagePayload,
      incomingMessage,
    );
    const encoder = new TextEncoder();
    let generator: AsyncGenerator<GenerateContentResponse> | null = null;
    let finalReply = "";
    let streamError: string | null = null;

    const stream = new ReadableStream({
      async start(controller) {
        let quotaDenied = false;

        async function createGenerator(model: string) {
          // Reserve quota immediately before the outbound Gemini request.
          // If the development budget or RPM limit is exhausted, never call Gemini.
          if (!reserveGeminiCall("chat")) {
            quotaDenied = true;
            return null;
          }

          return ai.models.generateContentStream({
            model,
            contents: [
              {
                role: "user",
                parts: multimodalPayload.parts,
              },
            ],
          });
        }

        // Try candidate models in order until one initializes. Newer "AQ."
        // keys may no longer have access to older models (e.g.
        // gemini-2.5-flash returns 404 "no longer available to new users",
        // gemini-2.0-flash may return 429 quota exhaustion).
        const candidateModels = [
          "gemini-3-flash-preview",
          "gemini-2.5-flash",
          "gemini-2.0-flash",
        ];
        let initErrorDetails: string | null = null;

        for (const model of candidateModels) {
          try {
            generator = await createGenerator(model);
            break;
          } catch (error) {
            initErrorDetails = extractApiError(error);
            console.warn(
              `Model "${model}" failed, attempting next model...\n${initErrorDetails}`
            );
          }
        }

        if (quotaDenied) {
          finalReply = buildFallbackReply(retrievedChunks);
          controller.enqueue(
            encoder.encode(
              JSON.stringify({ type: "chunk", text: finalReply }) + "\n"
            )
          );

          try {
            await prisma.chat.create({
              data: {
                message: encodedMessage,
                reply: finalReply,
                userId: session.user.id,
              },
            });

            try {
              await addMessage(
                session.user.id,
                conversation,
                "user",
                incomingMessage || "[Image attached]"
              );
              await addMessage(
                session.user.id,
                conversation,
                "assistant",
                finalReply
              );
            } catch (historyError) {
              logError("Failed to persist conversation messages", {
                userId: session.user.id,
                conversationId: conversation,
                error:
                  historyError instanceof Error
                    ? historyError.message
                    : String(historyError),
              });
            }
          } catch (persistError) {
            logError("Failed to persist quota fallback chat", {
              userId: session.user.id,
              conversationId: conversation,
              error:
                persistError instanceof Error
                  ? persistError.message
                  : String(persistError),
            });
          }

          const participatingAgents = plan.agents.map((task) => task.agentId);
          const agentNames = plan.agents.map((task) => task.agentName);
          const agentIcons = plan.agents.map((task) => task.agentIcon);
          const usedToolIds = agentResults
            .filter((result) => result.usedToolId)
            .map((result) => result.usedToolId as string);
          const usedToolLabels = agentResults
            .filter((result) => result.toolResult?.metadata?.label)
            .map((result) => result.toolResult!.metadata!.label as string);

          const usedConnectorIds = synthesizerOutput.usedConnectorIds;
          const usedConnectorNames = synthesizerOutput.usedConnectorNames;

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                type: "done",
                reply: finalReply,
                conversationId: conversation,
                retrievedDocumentTitles:
                  synthesizerOutput.retrievedDocumentTitles,
                sourcePaths: synthesizerOutput.sourcePaths,
                ragUsed,
                agent: participatingAgents[0] ?? "general",
                agentName: agentNames[0] ?? "General Assistant",
                agentIcon: agentIcons[0] ?? "🤖",
                routed: !plan.isGeneralOnly,
                agents: participatingAgents,
                agentNames,
                agentIcons,
                usedToolId,
                usedToolLabel,
                usedToolIds,
                usedToolLabels,
                usedConnectorIds,
                usedConnectorNames,
              }) + "\n"
            )
          );
          controller.close();
          return;
        }

        if (!generator) {
          const errorDetails =
            initErrorDetails ?? "Unable to initialize Gemini stream.";
          console.error(`Gemini API stream init failed:\n${errorDetails}`);
          logError("Gemini API stream init failed", {
            userId: session.user.id,
            conversationId: conversation,
            error: errorDetails,
          });
          streamError =
            "Unable to stream from Gemini: the configured models are " +
            "unavailable for this API key or the quota has been exceeded. " +
            "Please check your plan/billing or try again later.";
          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                type: "error",
                error: streamError,
              }) + "\n"
            )
          );
          controller.close();
          return;
        }

        try {
          for await (const chunk of generator) {
            // `text` is a getter property on GenerateContentResponse in @google/genai v2.x
            const text = chunk.text || "";
            if (!text) continue;
            finalReply += text;
            controller.enqueue(
              encoder.encode(
                JSON.stringify({ type: "chunk", text }) + "\n"
              )
            );
          }

          if (!finalReply) {
            finalReply = "No response from Gemini.";
          }

          await prisma.chat.create({
            data: {
              message: encodedMessage,
              reply: finalReply,
              userId: session.user.id,
            },
          });

          // Persist the turn to the Phase 4 conversation memory. The user
          // message and assistant reply are saved as separate Message rows so
          // the conversation history can be replayed on future turns. Failures
          // here are non-fatal — the streamed reply is still delivered.
          try {
            await addMessage(
              session.user.id,
              conversation,
              "user",
              incomingMessage || "[Image attached]"
            );
            await addMessage(session.user.id, conversation, "assistant", finalReply);
          } catch (historyError) {
            logError("Failed to persist conversation messages", {
              userId: session.user.id,
              conversationId: conversation,
              error:
                historyError instanceof Error
                  ? historyError.message
                  : String(historyError),
            });
          }

          // Phase 8 — the done event now includes all participating agents,
          // their names/icons, and all tool usage across agents.
          const participatingAgents = plan.agents.map((task) => task.agentId);
          const agentNames = plan.agents.map((task) => task.agentName);
          const agentIcons = plan.agents.map((task) => task.agentIcon);
          const usedToolIds = agentResults
            .filter((result) => result.usedToolId)
            .map((result) => result.usedToolId as string);
          const usedToolLabels = agentResults
            .filter((result) => result.toolResult?.metadata?.label)
            .map((result) => result.toolResult!.metadata!.label as string);

          const usedConnectorIds = synthesizerOutput.usedConnectorIds;
          const usedConnectorNames = synthesizerOutput.usedConnectorNames;

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                type: "done",
                reply: finalReply,
                conversationId: conversation,
                retrievedDocumentTitles: synthesizerOutput.retrievedDocumentTitles,
                sourcePaths: synthesizerOutput.sourcePaths,
                ragUsed,
                agent: participatingAgents[0] ?? "general",
                agentName: agentNames[0] ?? "General Assistant",
                agentIcon: agentIcons[0] ?? "🤖",
                routed: !plan.isGeneralOnly,
                agents: participatingAgents,
                agentNames,
                agentIcons,
                // Phase 7 — tool usage indicator. Present only when a tool
                // executed successfully so the UI can show e.g. "🧮 Calculator".
                usedToolId: usedToolId,
                usedToolLabel: usedToolLabel,
                usedToolIds,
                usedToolLabels,
                // Phase 10 — connector usage indicator.
                usedConnectorIds,
                usedConnectorNames,
              }) + "\n"
            )
          );
        } catch (error) {
          const streamErrorDetails = extractApiError(error);
          console.error(`Stream reading error:\n${streamErrorDetails}`);
          logError("Chat stream error", {
            userId: session.user.id,
            conversationId: conversation,
            error: streamErrorDetails,
          });
          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                type: "error",
                error: "Stream interrupted. Please try again.",
              }) + "\n"
            )
          );
        } finally {
          controller.close();
        }
      },
      cancel() {
        const activeGenerator = generator;
        if (activeGenerator && typeof activeGenerator.return === "function") {
          void activeGenerator.return({});
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    const errorDetails = extractApiError(error);
    console.error(`Chat API error:\n${errorDetails}`);

    return NextResponse.json(
      { success: false, error: "Server error" },
      { status: 500 }
    );
  }
}