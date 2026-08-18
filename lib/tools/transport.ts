/**
 * Transport Intelligence Tool.
 *
 * When the Transport agent runs, this tool executes the transport intelligence
 * pipeline (transport modes, route guidance, public transport, road safety,
 * honest traffic availability) and returns a trust-labelled summary.
 *
 * Enabled ONLY for the "transport" agent. It never invents traffic data.
 */
import type { Tool, ToolResult } from "./types";
import { getTransportIntel, type TransportIntel } from "@/lib/transport";

const TRANS_KEYWORDS = [
  "transport",
  "traffic",
  "route",
  "metro",
  "bus",
  "train",
  "railway",
  "auto",
  "cab",
  "travel",
  "commute",
  "way",
  "directions",
  "road safety",
  "helmet",
  "congestion",
  "public transport",
  "how to reach",
];

function looksLikeTransportQuery(input: string): boolean {
  const text = input.toLowerCase();
  return TRANS_KEYWORDS.some((kw) => text.includes(kw));
}

/** Formats a label prefix per trust category. */
function section(label: string, text: string): string {
  return `### ${label}\n${text}`;
}

function formatIntel(intel: TransportIntel): string {
  const parts: string[] = [];

  parts.push(
    section(
      "RESOLVED CONTEXT",
      `Intent: ${intel.resolved.intent} | Location: ${intel.resolved.location ?? "not specified"}`,
    ),
  );

  // Traffic (honest)
  parts.push(
    section(
      "TRAFFIC STATUS",
      intel.traffic.live
        ? `Location: ${intel.traffic.location}\n${intel.traffic.message}`
        : `Location: ${intel.traffic.location}\n${intel.traffic.message}`,
    ),
  );

  // Modes (REFERENCE)
  if (intel.modes.length > 0) {
    parts.push(
      section(
        "TRANSPORT MODES (REFERENCE — availability varies by location)",
        intel.modes
          .map(
            (m) =>
              `${m.name}: ${m.description}\n  Availability: ${m.availability}\n  Cost hint: ${m.costHint}`,
          )
          .join("\n"),
      ),
    );
  }

  // Public transport (REFERENCE)
  if (intel.publicTransport.length > 0) {
    parts.push(
      section(
        "PUBLIC TRANSPORT (REFERENCE — check official schedules)",
        intel.publicTransport
          .map((p) => `${p.name} (${p.coverage}): ${p.description}\n  Note: ${p.note}`)
          .join("\n"),
      ),
    );
  }

  // Road safety (FACT)
  if (intel.roadSafety.length > 0) {
    parts.push(
      section(
        "ROAD SAFETY (FACT — Motor Vehicles Act guidance)",
        intel.roadSafety
          .map((r) => `${r.topic}: ${r.summary}`)
          .join("\n"),
      ),
    );
  }

  return parts.join("\n\n");
}

async function execute(input: string): Promise<ToolResult> {
  const started = performance.now();
  const intel = await getTransportIntel({ query: input });
  return {
    success: true,
    toolId: "transport",
    output: formatIntel(intel),
    executionTime: performance.now() - started,
    metadata: {
      label: "🚦 Transport Intelligence",
      summary: `Transport intelligence for "${input}"`,
      source: "Curated transport reference knowledge (no live traffic API)",
      data: {
        intent: intel.resolved.intent,
        trafficLive: intel.traffic.live,
        modeCount: intel.modes.length,
      },
    },
  };
}

export const transportTool: Tool = {
  id: "transport",
  name: "Transport Intelligence",
  description:
    "Transport modes, route guidance, public transport info, and road safety. Never fabricates live traffic data.",
  enabledAgents: ["transport"],
  inputSchema: {
    type: "string",
    description: "Transport question (modes, route, public transport, road safety, traffic).",
  },
  canHandle: (input: string) => {
    try {
      return looksLikeTransportQuery(input);
    } catch {
      return false;
    }
  },
  execute: async (input: string) => {
    try {
      return await execute(input);
    } catch {
      return {
        success: false,
        toolId: "transport",
        output: "",
        executionTime: 0,
      };
    }
  },
};

export default transportTool;