/**
 * Education Intelligence — one composed pipeline.
 *
 * Given a query, resolves career guidance, skill recommendations, education
 * resources, learning roadmaps, scholarships, and education schemes — each
 * trust-labelled (reference knowledge vs. recommendation).
 */
import type { CareerInfo, SkillInfo, EducationResource, ScholarshipInfo, LearningRoadmap } from "./types";
import {
  getCareers,
  getSkills,
  getResources,
  getScholarships,
  getRoadmap,
} from "./kb";

export interface EducationIntelInput {
  /** Original user query (used to auto-detect context). */
  query?: string;
}

export interface EducationIntel {
  resolved: {
    intent: string;
  };
  careers: CareerInfo[];
  skills: SkillInfo[];
  resources: EducationResource[];
  scholarships: ScholarshipInfo[];
  roadmap?: LearningRoadmap;
}

function detectIntent(query: string): string {
  const lower = query.toLowerCase();
  if (/(scholarship|scheme|financial aid|stipend|fellowship)/.test(lower)) return "scholarships";
  if (/(career|job|what should i become|path|profession)/.test(lower)) return "career-guidance";
  if (/(skill|upskill|learn|training)/.test(lower)) return "skill-recommendation";
  if (/(roadmap|become|plan|steps|how to become)/.test(lower)) return "learning-roadmap";
  if (/(course|resource|study|online|platform)/.test(lower)) return "education-resources";
  return "general-education";
}

/** Composes the education intelligence pipeline. */
export async function getEducationIntel(
  input: EducationIntelInput
): Promise<EducationIntel> {
  const query = input.query ?? "";
  return {
    resolved: { intent: detectIntent(query) },
    careers: getCareers(query),
    skills: getSkills(query),
    resources: getResources(query),
    scholarships: getScholarships(query),
    roadmap: getRoadmap(query),
  };
}