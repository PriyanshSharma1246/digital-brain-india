/**
 * Healthcare Intelligence — module barrel.
 *
 * Exposes the whole healthcare intelligence vertical to the rest of DBI
 * (chat agents, tools, API routes, the dashboard) through one import.
 */
export type {
  DiseaseInfo,
  PublicHealth,
  GovernmentScheme,
  NearbyHealthcareResult,
} from "./health/types";
export type { HealthIntelInput, HealthIntel } from "./health/intel";

export { getHealthIntel } from "./health/intel";

export {
  getDiseases,
  getPublicHealth,
  getGovernmentSchemes,
  getEmergencyGuidance,
  getNearbyHealthcare,
  detectLocation,
  DISEASES,
  PUBLIC_HEALTH,
  GOVERNMENT_SCHEMES,
  EMERGENCY_GUIDANCE,
} from "./health/kb";
