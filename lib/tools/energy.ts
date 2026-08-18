/**
 * Energy Intelligence Tool.
 *
 * When the Energy agent runs, this tool executes the energy intelligence
 * pipeline (electricity info, renewable sources, energy-saving tips, EV info,
 * government energy schemes) and returns a trust-labelled summary.
 *
 * Enabled ONLY for the "energy" agent.
 */
import type { Tool, ToolResult } from "./types";
import { getEnergyIntel, type EnergyIntel } from "@/lib/energy";

const ENERGY_KEYWORDS = [
  "electricity",
  "bill",
  "tariff",
  "power",
  "energy",
  "solar",
  "renewable",
  "wind",
  "biogas",
  "ev",
  "electric vehicle",
  "charging",
  "meter",
  "save energy",
  "subsidy",
  "surya ghar",
  "kausum",
  "fame",
];

function looksLikeEnergyQuery(input: string): boolean {
  const text = input.toLowerCase();
  return ENERGY_KEYWORDS.some((kw) => text.includes(kw));
}

/** Formats a label prefix per trust category. */
function section(label: string, text: string): string {
  return `### ${label}\n${text}`;
}

function formatIntel(intel: EnergyIntel): string {
  const parts: string[] = [];

  parts.push(
    section("RESOLVED CONTEXT", `Intent: ${intel.resolved.intent}`),
  );

  // Electricity (REFERENCE)
  if (intel.electricity.length > 0) {
    parts.push(
      section(
        "ELECTRICITY INFORMATION (REFERENCE — check your DISCOM for live tariff)",
        intel.electricity.map((e) => `${e.topic}: ${e.summary}`).join("\n"),
      ),
    );
  }

  // Renewables (GUIDANCE / RECOMMENDATION)
  if (intel.renewables.length > 0) {
    parts.push(
      section(
        "RENEWABLE ENERGY OPTIONS (REFERENCE — assess site suitability)",
        intel.renewables
          .map(
            (r) =>
              `${r.name}: ${r.description}\n  Suitability: ${r.suitability}\n  Considerations: ${r.considerations}`,
          )
          .join("\n"),
      ),
    );
  }

  // Savings (RECOMMENDATION)
  if (intel.savings.length > 0) {
    parts.push(
      section(
        "ENERGY-SAVING RECOMMENDATIONS",
        intel.savings.map((s) => `${s.title}: ${s.detail}`).join("\n"),
      ),
    );
  }

  // EVs (REFERENCE)
  if (intel.evs.length > 0) {
    parts.push(
      section(
        "ELECTRIC VEHICLES (REFERENCE)",
        intel.evs.map((e) => `${e.topic}: ${e.summary}`).join("\n"),
      ),
    );
  }

  // Schemes (FACT)
  if (intel.schemes.length > 0) {
    parts.push(
      section(
        "GOVERNMENT ENERGY SCHEMES (FACT — verify eligibility on official portal)",
        intel.schemes
          .map(
            (s) =>
              `${s.name}: ${s.summary}\n  Eligibility: ${s.eligibility} (Source: ${s.source})`,
          )
          .join("\n"),
      ),
    );
  }

  return parts.join("\n\n");
}

async function execute(input: string): Promise<ToolResult> {
  const started = performance.now();
  const intel = await getEnergyIntel({ query: input });
  return {
    success: true,
    toolId: "energy",
    output: formatIntel(intel),
    executionTime: performance.now() - started,
    metadata: {
      label: "⚡ Energy Intelligence",
      summary: `Energy intelligence for "${input}"`,
      source: "Ministry of New & Renewable Energy + curated energy knowledge",
      data: {
        intent: intel.resolved.intent,
        renewableCount: intel.renewables.length,
        schemeCount: intel.schemes.length,
      },
    },
  };
}

export const energyTool: Tool = {
  id: "energy",
  name: "Energy Intelligence",
  description:
    "Electricity info, renewable energy guidance, energy-saving tips, EV info, and government energy schemes.",
  enabledAgents: ["energy"],
  inputSchema: {
    type: "string",
    description: "Energy question (electricity, solar, EV, savings, schemes).",
  },
  canHandle: (input: string) => {
    try {
      return looksLikeEnergyQuery(input);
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
        toolId: "energy",
        output: "",
        executionTime: 0,
      };
    }
  },
};

export default energyTool;