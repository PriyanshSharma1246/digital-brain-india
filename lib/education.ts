/**
 * Education Intelligence — module barrel.
 *
 * Exposes the whole education intelligence vertical to the rest of DBI
 * (chat agents, tools, API routes, the dashboard) through one import.
 */
export type {
  CareerInfo,
  SkillInfo,
  EducationResource,
  ScholarshipInfo,
  LearningRoadmap,
} from "./education/types";
export type { EducationIntelInput, EducationIntel } from "./education/intel";

export { getEducationIntel } from "./education/intel";

export {
  getCareers,
  getSkills,
  getResources,
  getScholarships,
  getRoadmap,
  CAREERS,
  SKILLS,
  EDUCATION_RESOURCES,
  SCHOLARSHIPS,
  ROADMAPS,
} from "./education/kb";
