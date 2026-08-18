/**
 * Government Schemes (Agriculture).
 *
 * Static reference summaries of major agriculture schemes. DBI never invents
 * eligibility requirements — every entry points to the official portal and
 * reminds the user to verify current eligibility/criteria there.
 */
import type { AgriSource } from "./types";

export interface AgriScheme {
  id: string;
  name: string;
  fullName: string;
  summary: string;
  /** What the scheme provides (objective). */
  benefits: string[];
  source: AgriSource;
  /** Reminder appended whenever scheme info is shown. */
  eligibilityCaveat: string;
}

const OFFICIAL =
  "Verify current eligibility, benefits and application process on the official portal before relying on this summary — schemes change.";

export const AGRI_SCHEMES: AgriScheme[] = [
  {
    id: "pm-kisan",
    name: "PM-KISAN",
    fullName: "Pradhan Mantri Kisan Samman Nidhi",
    summary:
      "Direct income support for eligible small and marginal farmer families to help stabilise farm incomes.",
    benefits: ["Direct income support to eligible landholding farmer families"],
    source: { name: "PM-KISAN official portal", url: "https://pmkisan.gov.in" },
    eligibilityCaveat: OFFICIAL,
  },
  {
    id: "pmfby",
    name: "PMFBY",
    fullName: "Pradhan Mantri Fasal Bima Yojana",
    summary:
      "Crop insurance to protect farmers against crop loss from natural calamities, pests and disease.",
    benefits: ["Crop insurance cover", "Low farmer premium"],
    source: { name: "PMFBY official portal", url: "https://pmfby.gov.in" },
    eligibilityCaveat: OFFICIAL,
  },
  {
    id: "kcc",
    name: "KCC",
    fullName: "Kisan Credit Card",
    summary:
      "Short-term credit facility for farmers to meet cultivation, and investment needs.",
    benefits: ["Access to short-term credit", "Flexible withdrawals"],
    source: {
      name: "NABARD / RBI KCC guidance",
      url: "https://www.nabard.org",
    },
    eligibilityCaveat: OFFICIAL,
  },
  {
    id: "pm-aasha",
    name: "PM-AASHA",
    fullName: "Pradhan Mantri Annadata Aay Sanrakshan Abhiyan",
    summary:
      "Supportive procurement and marketing to ensure farmers get fair prices.",
    benefits: ["Price support mechanisms", "Market intervention"],
    source: {
      name: "Department of Agriculture & Farmers Welfare",
      url: "https://agricoop.nic.in",
    },
    eligibilityCaveat: OFFICIAL,
  },
  {
    id: "soil-health-card",
    name: "Soil Health Card",
    fullName: "Soil Health Card Scheme",
    summary:
      "Provides farmers with soil nutrient status and fertiliser recommendations for their land.",
    benefits: ["Soil health report", "Fertiliser recommendations"],
    source: {
      name: "Soil Health Card portal",
      url: "https://soilhealth.dac.gov.in",
    },
    eligibilityCaveat: OFFICIAL,
  },
];

/** Returns all agriculture schemes (with the verify-eligibility caveat). */
export function listSchemes(): AgriScheme[] {
  return AGRI_SCHEMES;
}

/** Looks up a single scheme by name/id (loose match). */
export function getScheme(query: string | undefined): AgriScheme | null {
  if (!query) return null;
  const key = query.toLowerCase();
  return (
    AGRI_SCHEMES.find(
      (s) =>
        key.includes(s.id) ||
        key.includes(s.name.toLowerCase()) ||
        s.fullName.toLowerCase().includes(key),
    ) ?? null
  );
}

/** Formats schemes into prompt-ready text. */
export function formatSchemes(schemes: AgriScheme[]): string {
  if (schemes.length === 0) return "No matching agriculture schemes found.";
  return schemes
    .map(
      (s, i) =>
        `[${i + 1}] ${s.name} — ${s.fullName}\n` +
        `Summary: ${s.summary}\n` +
        `Benefits: ${s.benefits.join(", ")}\n` +
        `Important: ${s.eligibilityCaveat}\n` +
        `Source: ${s.source.name} (${s.source.url ?? "link tbd"})`,
    )
    .join("\n\n");
}
