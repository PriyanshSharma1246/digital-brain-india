/**
 * Healthcare Intelligence — one composed pipeline.
 *
 * Given an optional query and location, this resolves disease information,
 * public-health topics, government health schemes, emergency guidance, and
 * nearby-healthcare availability — each clearly trust-labelled.
 *
 * Every section carries trust labels so DBI never presents AI reasoning or a
 * prediction as verified medical fact, and it never fabricates disease facts
 * or live facility data.
 */
import type { DiseaseInfo, PublicHealth, GovernmentScheme } from "./types";
import {
  getDiseases,
  getPublicHealth,
  getGovernmentSchemes,
  getEmergencyGuidance,
  getNearbyHealthcare,
  detectLocation,
} from "./kb";

export interface HealthIntelInput {
  /** Original user query (used to auto-detect context). */
  query?: string;
  /** Explicit location (city/district). Overrides detection. */
  location?: string;
}

export interface HealthIntel {
  resolved: {
    location?: string;
    intent: string;
  };
  diseases: DiseaseInfo[];
  publicHealth: PublicHealth[];
  schemes: GovernmentScheme[];
  emergencyGuidance?: string;
  nearby: {
    available: boolean;
    location: string;
    message: string;
  };
}

/** Detects a coarse intent from the query for the UI summary. */
function detectIntent(query: string): string {
  const lower = query.toLowerCase();
  if (/\b(disease|symptom|fever|cough|diabetes|malaria|dengue|tb|tuberculosis)\b/.test(lower)) {
    return "disease-information";
  }
  if (/\b(scheme|ayushman|pmjay|insurance|benefit|cover|health card)\b/.test(lower)) {
    return "health-schemes";
  }
  if (/\b(emergency|urgent|severe|immediate)\b/.test(lower)) {
    return "emergency-guidance";
  }
  if (/\b(nearby|hospital|clinic|where|pharmacy)\b/.test(lower)) {
    return "nearby-healthcare";
  }
  if (/health|wellness|prevent|nutrition|vaccin/.test(lower)) {
    return "public-health";
  }
  return "general-health";
}

/** Composes the healthcare intelligence pipeline. */
export async function getHealthIntel(
  input: HealthIntelInput
): Promise<HealthIntel> {
  const query = input.query ?? "";
  const location = detectLocation(query, input.location);

  const intel = await getNearbyHealthcare(query, input.location);

  return {
    resolved: {
      location,
      intent: detectIntent(query),
    },
    diseases: getDiseases(query),
    publicHealth: getPublicHealth(query),
    schemes: getGovernmentSchemes(query),
    emergencyGuidance: getEmergencyGuidance(query),
    nearby: {
      available: intel.available,
      location: intel.location,
      message: intel.message,
    },
  };
}