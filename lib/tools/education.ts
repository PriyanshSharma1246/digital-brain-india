/**
 * Education Intelligence Tool.
 *
 * When the Education agent runs, this tool executes the education
 * intelligence pipeline (career guidance, skills, resources, roadmap,
 * scholarships/schemes) and returns a trust-labelled summary that flows into
 * the synthesizer with a visible tool badge.
 *
 * Enabled ONLY for the "education" agent.
 */
import type { Tool, ToolResult } from "./types";
import { getEducationIntel, type EducationIntel } from "@/lib/education";

const EDU_KEYWORDS = [
  "career",
  "skill",
  "course",
  "study",
  "learn",
  "college",
  "university",
  "school",
  "scholarship",
  "admission",
  "exam",
  "degree",
  "student",
  "syllabus",
  "roadmap",
  "become",
  "how to become",
  "nep",
  "engineering",
  "upsc",
  "jee",
  "neet",
];

function looksLikeEducationQuery(input: string): boolean {
  const text = input.toLowerCase();
  return EDU_KEYWORDS.some((kw) => text.includes(kw));
}

/** Formats a label prefix per trust category. */
function section(label: string, text: string): string {
  return `### ${label}\n${text}`;
}

function formatIntel(intel: EducationIntel): string {
  const parts: string[] = [];

  parts.push(
    section("RESOLVED CONTEXT", `Intent: ${intel.resolved.intent}`),
  );

  // Careers (REFERENCE)
  if (intel.careers.length > 0) {
    parts.push(
      section(
        "CAREER GUIDANCE (REFERENCE KNOWLEDGE — guidance, not a guarantee)",
        intel.careers
          .map(
            (c) =>
              `${c.name}: ${c.description}\n  Skills: ${c.skills.join(", ")}\n  Education path: ${c.educationPath}\n  Outlook: ${c.outlook}`,
          )
          .join("\n"),
      ),
    );
  }

  // Skills (RECOMMENDATION)
  if (intel.skills.length > 0) {
    parts.push(
      section(
        "SKILL RECOMMENDATIONS (GUIDANCE)",
        intel.skills
          .map(
            (s) =>
              `${s.name} (${s.category}): ${s.description}\n  Resources: ${s.resources.join(", ")}`,
          )
          .join("\n"),
      ),
    );
  }

  // Resources (FACT/reference)
  if (intel.resources.length > 0) {
    parts.push(
      section(
        "EDUCATION RESOURCES (REFERENCE)",
        intel.resources
          .map(
            (r) =>
              `${r.title} (${r.type}, ${r.provider}): ${r.description}${r.url ? ` — ${r.url}` : ""}`,
          )
          .join("\n"),
      ),
    );
  }

  // Roadmap (RECOMMENDATION)
  if (intel.roadmap) {
    parts.push(
      section(
        `LEARNING ROADMAP: ${intel.roadmap.goal} (SUGGESTED STEPS)`,
        intel.roadmap.steps.map((s) => `${s.step}: ${s.detail}`).join("\n"),
      ),
    );
  }

  // Scholarships (FACT)
  if (intel.scholarships.length > 0) {
    parts.push(
      section(
        "SCHOLARSHIPS & SCHEMES (FACT — verify eligibility on official portal)",
        intel.scholarships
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
  const intel = await getEducationIntel({ query: input });
  return {
    success: true,
    toolId: "education",
    output: formatIntel(intel),
    executionTime: performance.now() - started,
    metadata: {
      label: "📚 Education Intelligence",
      summary: `Education intelligence for "${input}"`,
      source: "Ministry of Education / NEP 2020 + curated education knowledge",
      data: {
        intent: intel.resolved.intent,
        careerCount: intel.careers.length,
        skillCount: intel.skills.length,
        scholarshipCount: intel.scholarships.length,
      },
    },
  };
}

export const educationTool: Tool = {
  id: "education",
  name: "Education Intelligence",
  description:
    "Career guidance, skill recommendations, learning roadmaps, education resources, and scholarships.",
  enabledAgents: ["education"],
  inputSchema: {
    type: "string",
    description: "Education question (career, skills, courses, scholarship, roadmap).",
  },
  canHandle: (input: string) => {
    try {
      return looksLikeEducationQuery(input);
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
        toolId: "education",
        output: "",
        executionTime: 0,
      };
    }
  },
};

export default educationTool;
