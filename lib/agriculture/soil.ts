/**
 * Soil Intelligence — soil types, nutrients, and crop–soil matching.
 *
 * Static reference knowledge about India's major soil groups and their
 * characteristics. Matching is rule-based and returned tagged as reference +
 * "ai-reasoning", never as measured soil data.
 */
import type { CropProfile } from "./crops";

export interface SoilProfile {
  id: string;
  name: string;
  /** Characteristics of the soil group. */
  description: string;
  /** Key nutrients / fertility considerations. */
  nutrients: string[];
  /** Typical crops that grow well here. */
  suitedCrops: string[];
  /** Drainage / workability note. */
  drainage: string;
}

/** Curated reference dataset of India's major soil groups (sources: NCERT/ICAR). */
export const SOILS: Record<string, SoilProfile> = {
  alluvial: {
    id: "alluvial",
    name: "Alluvial",
    description:
      "Very fertile, found in river plains (Indo-Gangetic belt); rich in potash and lime.",
    nutrients: ["potash", "lime", "low nitrogen"],
    suitedCrops: ["wheat", "rice", "sugarcane", "maize", "mustard"],
    drainage: "Good; the most widely cultivated soil in India.",
  },
  black: {
    id: "black",
    name: "Black (Regur)",
    description:
      "High moisture-retaining clay soil of the Deccan trap; suitable for cotton.",
    nutrients: ["calcium", "magnesium", "iron"],
    suitedCrops: ["cotton", "soybean", "chickpea", "sugarcane"],
    drainage: "Poor to moderate; sticky when wet, cracks when dry.",
  },
  red: {
    id: "red",
    name: "Red",
    description:
      "Conspicuously red from iron-oxide; found across peninsular India; low nitrogen/phosphate.",
    nutrients: ["iron", "low nitrogen", "low phosphorus"],
    suitedCrops: ["millet", "groundnut", "maize"],
    drainage: "Moderate; benefits from fertilization.",
  },
  laterite: {
    id: "laterite",
    name: "Laterite",
    description:
      "Leached soil of high-rainfall regions; low fertility, needs inputs.",
    nutrients: ["low organic matter", "low nitrogen"],
    suitedCrops: ["millet", "groundnut", "tea", "coconut"],
    drainage: "Good; acidic tendency.",
  },
  desert: {
    id: "desert",
    name: "Desert / Arid",
    description:
      "Sandy, low-moisture soils of western India; needs irrigation and organic matter.",
    nutrients: ["low nitrogen", "low organic matter"],
    suitedCrops: ["millet", "groundnut", "drought-tolerant crops"],
    drainage: "Excessive; low water-holding capacity.",
  },
  "sandy-loam": {
    id: "sandy-loam",
    name: "Sandy Loam",
    description:
      "Well-drained, easier to till; ideal for root vegetables and groundnut.",
    nutrients: ["moderate"],
    suitedCrops: ["groundnut", "potato", "tomato", "millet"],
    drainage: "Good; lower water retention.",
  },
  clay: {
    id: "clay",
    name: "Clay / Heavy",
    description:
      "Fine, moisture-retentive soil; good for paddy but prone to waterlogging.",
    nutrients: ["high", "retains nutrients"],
    suitedCrops: ["rice", "sugarcane"],
    drainage: "Poor; needs good drainage for non-paddy crops.",
  },
};

/** Returns a soil profile by name (aliases supported). */
export function getSoil(name: string | undefined): SoilProfile | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  if (SOILS[key]) return SOILS[key];
  return Object.values(SOILS).find((s) => s.name.toLowerCase() === key) ?? null;
}

/** Any soil profile, regardless of exact match (used for gentle matching). */
export function allSoils(): SoilProfile[] {
  return Object.values(SOILS);
}

/** Verifies whether a crop profile lists a soil as suitable. */
export function isSoilSuitableForCrop(
  soil: string | undefined,
  crop: CropProfile | null,
): boolean {
  if (!soil || !crop) return true;
  const key = soil.trim().toLowerCase();
  return crop.soils.some(
    (s) =>
      key.includes(s) ||
      s.includes(key) ||
      key.split("-").some((t) => s.includes(t)),
  );
}

/** Returns nutrients relevant to a soil group. */
export function nutrientsForSoil(soil: string | undefined): string[] {
  const profile = getSoil(soil);
  if (!profile) return [];
  return profile.nutrients;
}

/**
 * Lists crops suited to a soil group (rule-based, from the reference dataset).
 */
export function cropsForSoil(soil: string | undefined): string[] {
  const profile = getSoil(soil);
  if (!profile) return [];
  return profile.suitedCrops;
}

/** Info about a soil type as plain text for prompts / citations. */
export function describeSoil(soil: string | undefined): string {
  const profile = getSoil(soil);
  if (!profile) return "No soil type specified.";
  return `${profile.name} soil — ${profile.description} Nutrients: ${profile.nutrients.join(", ")}. Suitable for: ${profile.suitedCrops.join(", ")}.`;
}
