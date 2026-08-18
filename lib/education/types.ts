/**
 * Education Intelligence — type definitions.
 *
 * Types for career guidance, skill recommendations, education resources,
 * learning roadmaps, and scholarships/schemes. Trust-labelled so DBI clearly
 * distinguishes reference knowledge from recommendations.
 */

/** A career field / pathway suggestion. */
export interface CareerInfo {
  name: string;
  description: string;
  skills: string[];
  educationPath: string;
  outlook: string;
}

/** A skill recommendation. */
export interface SkillInfo {
  name: string;
  category: string;
  description: string;
  resources: string[];
}

/** An education resource (course, portal, platform). */
export interface EducationResource {
  title: string;
  type: "course" | "portal" | "platform" | "programme";
  description: string;
  provider: string;
  url?: string;
}

/** A scholarship or education scheme. */
export interface ScholarshipInfo {
  name: string;
  summary: string;
  eligibility: string;
  source: string;
}

/** A multi-step learning roadmap. */
export interface LearningRoadmap {
  goal: string;
  steps: Array<{
    step: string;
    detail: string;
  }>;
}
