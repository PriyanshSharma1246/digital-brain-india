/**
 * Healthcare Intelligence Tool.
 *
 * When the Healthcare agent runs, this tool executes the healthcare
 * decision-support pipeline (disease information, public health guidance,
 * nearby healthcare, government schemes, emergency guidance) and returns
 * a trust-labelled summary that flows into the synthesizer with a visible
 * tool badge.
 *
 * Enabled ONLY for the "healthcare" agent so it never shadows universal
 * tools for other agents.
 */
import type { Tool, ToolResult } from "./types";
import { getHealthIntel, type HealthIntel } from "@/lib/health";

const HC_KEYWORDS = [
  "doctor",
  "hospital",
  "clinic",
  "treatment",
  "medicine",
  "medication",
  "symptom",
  "disease",
  "ailment",
  "fever",
  "cough",
  "headache",
  "diabetes",
  "blood pressure",
  "bp",
  "vaccine",
  "immunization",
  "ayushman",
  "pmjay",
  "health card",
  "scheme",
  "emergency",
  "urgent",
  "nearby",
  "dengue",
  "malaria",
  "tuberculosis",
  "malnutrition",
];

function looksLikeHealthcareQuery(input: string): boolean {
  const text = input.toLowerCase();
  return HC_KEYWORDS.some((kw) => text.includes(kw));
}

/** Formats a label prefix per trust category. */
function section(label: string, text: string): string {
  return `### ${label}\n${text}`;
}

function formatIntel(intel: HealthIntel): string {
  const parts: string[] = [];

  parts.push(
    section(
      "RESOLVED CONTEXT",
      `Location: ${intel.resolved.location ?? "not specified"} | Intent: ${intel.resolved.intent}`,
    ),
  );

  // Disease information (FACT / reference knowledge)
  if (intel.diseases.length > 0) {
    parts.push(
      section(
        "DISEASE INFORMATION (REFERENCE KNOWLEDGE — verify with a doctor)",
        intel.diseases
          .map(
            (d) =>
              `${d.name} [severity: ${d.severity}]: ${d.description}\n  Prevention: ${d.prevention}\n  When to seek care: ${d.whenToSeekCare}`,
          )
          .join("\n"),
      ),
    );
  }

  // Public health (FACT)
  if (intel.publicHealth.length > 0) {
    parts.push(
      section(
        "PUBLIC HEALTH (FACT — general guidance)",
        intel.publicHealth
          .map((p) => `${p.topic}: ${p.summary} (Source: ${p.source})`)
          .join("\n"),
      ),
    );
  }

  // Emergency (RECOMMENDATION)
  if (intel.emergencyGuidance) {
    parts.push(
      section(
        "EMERGENCY GUIDANCE (RECOMMENDATION — call 112/108 for urgent care)",
        intel.emergencyGuidance,
      ),
    );
  }

  // Government schemes (FACT)
  if (intel.schemes.length > 0) {
    parts.push(
      section(
        "GOVERNMENT HEALTH SCHEMES (FACT — verify eligibility on official portal)",
        intel.schemes
          .map((s) => `${s.name}: ${s.summary}\n  Eligibility: ${s.eligibility} (Source: ${s.source})`)
          .join("\n"),
      ),
    );
  }

  // Nearby healthcare (LIVE DATA when available)
  if (intel.nearby.available) {
    parts.push(
      section(
        "NEARBY HEALTHCARE (LIVE DATA)",
        `Location: ${intel.nearby.location}\n${intel.nearby.message}`,
      ),
    );
  } else {
    parts.push(
      section(
        "NEARBY HEALTHCARE (UNAVAILABLE)",
        intel.nearby.message,
      ),
    );
  }

  // Trust note
  parts.push(
    "*Trust labels: FACT = verified reference info; LIVE DATA = verified live info; RECOMMENDATION = AI guidance. For a diagnosis or emergency, always consult a qualified medical professional.*",
  );

  return parts.join("\n\n");
}

async function execute(input: string): Promise<ToolResult> {
  const started = performance.now();
  const intel = await getHealthIntel({ query: input });
  return {
    success: true,
    toolId: "healthcare",
    output: formatIntel(intel),
    executionTime: performance.now() - started,
    metadata: {
      label: "🏥 Healthcare Intelligence",
      summary: `Healthcare intelligence for "${input}"`,
      source: "Ministry of Health / WHO India + curated health reference knowledge",
      data: {
        location: intel.resolved.location ?? null,
        diseaseCount: intel.diseases.length,
        emergency: !!intel.emergencyGuidance,
        schemeCount: intel.schemes.length,
      },
    },
  };
}

export const healthcareTool: Tool = {
  id: "healthcare",
  name: "Healthcare Intelligence",
  description:
    "Health advisory, disease information, public health guidance, and government health schemes.",
  enabledAgents: ["healthcare"],
  inputSchema: {
    type: "string",
    description: "Health question (symptoms, disease, scheme, emergency, nearby care).",
  },
  canHandle: (input: string) => {
    try {
      return looksLikeHealthcareQuery(input);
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
        toolId: "healthcare",
        output: "",
        executionTime: 0,
      };
    }
  },
};

export default healthcareTool;
