/**
 * Healthcare Intelligence — type definitions.
 *
 * Types for disease info, public health, government schemes, and nearby
 * healthcare. Mirrors the trust-first architecture used by the Agriculture
 * module so every section can be clearly labelled (FACT / LIVE DATA /
 * RECOMMENDATION / AI-REASONING).
 */

/** A single disease / condition fact sheet. */
export interface DiseaseInfo {
  name: string;
  description: string;
  prevention: string;
  whenToSeekCare: string;
  severity: "low" | "medium" | "high";
}

/** A public-health topic (vaccination, sanitation, nutrition...). */
export interface PublicHealth {
  topic: string;
  summary: string;
  source: string;
}

/** A government health scheme (Ayushman Bharat, PM-JAY...). */
export interface GovernmentScheme {
  name: string;
  summary: string;
  eligibility: string;
  source: string;
}

/** Result of a nearby-healthcare lookup (live data when available). */
export interface NearbyHealthcareResult {
  available: boolean;
  location: string;
  message: string;
  facilities?: Array<{
    name: string;
    type: "hospital" | "clinic" | "pharmacy";
    distanceKm: number;
  }>;
}

/** Raw input for the healthcare intelligence pipeline. */
export interface HealthQuery {
  query: string;
  location?: string;
}

/** Composed, trust-labelled context for a healthcare query. */
export interface ResolvedContext {
  location?: string;
  diseases: DiseaseInfo[];
  publicHealth: PublicHealth[];
  schemes: GovernmentScheme[];
  emergencyGuidance?: string;
  nearby: NearbyHealthcareResult;
}
