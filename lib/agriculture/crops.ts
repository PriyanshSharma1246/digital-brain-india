/**
 * Crop Intelligence — crop knowledge base + suitability scoring.
 *
 * The crop dataset is curated, static reference knowledge suitable for
 * India's major crops (season, duration, water/soil/temperature needs). The
 * recommendation function is explicitly rule-based: it scores how well each
 * crop matches an optional location/season/soil context and returns it tagged
 * as "recommendation" + "ai-reasoning" — never presented as measured data.
 */
export type CropSeason = "kharif" | "rabi" | "zaid";
export type WaterNeed = "low" | "medium" | "high";

export interface CropProfile {
  id: string;
  name: string;
  /** Common table name (lowercase) for matching. */
  aliases: string[];
  type: string; // cereal | pulse | oilseed | fibre | cash | vegetable
  seasons: CropSeason[];
  /** Duration range in days. */
  growingPeriodDays: { min: number; max: number };
  waterNeed: WaterNeed;
  idealTempC: { min: number; max: number };
  /** Preferred soil types (see lib/agriculture/soil.ts). */
  soils: string[];
  /** Typical reference yield (tonnes/hectare) — a REFERENCE, not a forecast. */
  referenceYieldTPerHa: number;
  note: string;
}

/**
 * Curated reference dataset for India's major field + horticultural crops.
 * Values are general agronomic references (sources: ICAR / Agriculture
 * Ministry crop guides). Treat as reference knowledge, not live data.
 */
export const CROPS: Record<string, CropProfile> = {
  wheat: {
    id: "wheat",
    name: "Wheat",
    aliases: ["wheat", "gehu"],
    type: "cereal",
    seasons: ["rabi"],
    growingPeriodDays: { min: 100, max: 140 },
    waterNeed: "medium",
    idealTempC: { min: 14, max: 22 },
    soils: ["alluvial", "loam", "clay-loam"],
    referenceYieldTPerHa: 3.4,
    note: "Grown in the rabi (winter) season; sensitive to very high temperatures during grain filling.",
  },
  rice: {
    id: "rice",
    name: "Rice",
    aliases: ["rice", "paddy", "dhan", "chawal"],
    type: "cereal",
    seasons: ["kharif"],
    growingPeriodDays: { min: 120, max: 150 },
    waterNeed: "high",
    idealTempC: { min: 22, max: 34 },
    soils: ["clay", "clay-loam", "alluvial"],
    referenceYieldTPerHa: 2.7,
    note: "Kharif (monsoon) crop; requires puddled, high-water conditions.",
  },
  maize: {
    id: "maize",
    name: "Maize",
    aliases: ["maize", "corn", "makka", "bhutta"],
    type: "cereal",
    seasons: ["kharif", "rabi"],
    growingPeriodDays: { min: 90, max: 120 },
    waterNeed: "medium",
    idealTempC: { min: 21, max: 30 },
    soils: ["loam", "sandy-loam", "alluvial"],
    referenceYieldTPerHa: 2.9,
    note: "Grown in both kharif and rabi in many states; well-drained soils preferred.",
  },
  chickpea: {
    id: "chickpea",
    name: "Chickpea (Bengal Gram)",
    aliases: ["chickpea", "bengal gram", "chana", "gram"],
    type: "pulse",
    seasons: ["rabi"],
    growingPeriodDays: { min: 95, max: 120 },
    waterNeed: "low",
    idealTempC: { min: 15, max: 25 },
    soils: ["sandy-loam", "black", "heavy-soil"],
    referenceYieldTPerHa: 1.1,
    note: "Rabi pulse; grows well on residual moisture, avoids waterlogging.",
  },
  groundnut: {
    id: "groundnut",
    name: "Groundnut",
    aliases: ["groundnut", "peanut", "moongfali"],
    type: "oilseed",
    seasons: ["kharif"],
    growingPeriodDays: { min: 100, max: 130 },
    waterNeed: "medium",
    idealTempC: { min: 24, max: 33 },
    soils: ["sandy-loam", "loamy-sand"],
    referenceYieldTPerHa: 1.1,
    note: "Prefers well-drained sandy-loam soils; sensitive to waterlogging.",
  },
  soybean: {
    id: "soybean",
    name: "Soybean",
    aliases: ["soybean", "soya", "soy"],
    type: "oilseed",
    seasons: ["kharif"],
    growingPeriodDays: { min: 90, max: 120 },
    waterNeed: "medium",
    idealTempC: { min: 22, max: 30 },
    soils: ["black", "loam", "clay-loam"],
    referenceYieldTPerHa: 1.2,
    note: "Major kharif oilseed in Madhya Pradesh and Maharashtra; needs well-drained soil.",
  },
  mustard: {
    id: "mustard",
    name: "Mustard (Rapeseed)",
    aliases: ["mustard", "rapeseed", "sarson", "rai"],
    type: "oilseed",
    seasons: ["rabi"],
    growingPeriodDays: { min: 105, max: 130 },
    waterNeed: "low",
    idealTempC: { min: 12, max: 25 },
    soils: ["alluvial", "loam", "clay-loam"],
    referenceYieldTPerHa: 1.2,
    note: "Rabi oilseed; low water requirement, cool-season growth.",
  },
  sugarcane: {
    id: "sugarcane",
    name: "Sugarcane",
    aliases: ["sugarcane", "ganna", "sugar cane"],
    type: "cash",
    seasons: ["kharif"],
    growingPeriodDays: { min: 300, max: 420 },
    waterNeed: "high",
    idealTempC: { min: 26, max: 34 },
    soils: ["loam", "clay-loam", "alluvial"],
    referenceYieldTPerHa: 70,
    note: "Long-duration, water-intensive cash crop; needs fertile, well-drained soils.",
  },
  cotton: {
    id: "cotton",
    name: "Cotton",
    aliases: ["cotton", "kapas", "rui"],
    type: "fibre",
    seasons: ["kharif"],
    growingPeriodDays: { min: 160, max: 200 },
    waterNeed: "medium",
    idealTempC: { min: 24, max: 34 },
    soils: ["black", "deep-black"],
    referenceYieldTPerHa: 0.9,
    note: "Thrives on black (regur) cotton soils; warm, sunny conditions.",
  },
  millet: {
    id: "millet",
    name: "Millet (Bajra)",
    aliases: ["millet", "bajra", "pearl millet"],
    type: "cereal",
    seasons: ["kharif"],
    growingPeriodDays: { min: 70, max: 100 },
    waterNeed: "low",
    idealTempC: { min: 25, max: 33 },
    soils: ["sandy-loam", "shallow", "light-soil"],
    referenceYieldTPerHa: 1.2,
    note: "Drought-tolerant kharif cereal for semi-arid regions.",
  },
  tomato: {
    id: "tomato",
    name: "Tomato",
    aliases: ["tomato", "tamatar"],
    type: "vegetable",
    seasons: ["kharif", "rabi", "zaid"],
    growingPeriodDays: { min: 90, max: 120 },
    waterNeed: "medium",
    idealTempC: { min: 18, max: 27 },
    soils: ["loam", "sandy-loam"],
    referenceYieldTPerHa: 22,
    note: "Multiple-season vegetable; needs regular but not excessive water.",
  },
  potato: {
    id: "potato",
    name: "Potato",
    aliases: ["potato", "aloo"],
    type: "vegetable",
    seasons: ["rabi"],
    growingPeriodDays: { min: 90, max: 110 },
    waterNeed: "medium",
    idealTempC: { min: 15, max: 25 },
    soils: ["sandy-loam", "loam"],
    referenceYieldTPerHa: 22,
    note: "Cool-season crop; well-drained loose soils to allow tuber formation.",
  },
};

/** Looks up a crop by name / alias (case-insensitive). */
export function getCrop(name: string | undefined): CropProfile | null {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  if (CROPS[key]) return CROPS[key];
  return (
    Object.values(CROPS).find((c) => c.aliases.some((a) => a === key)) ?? null
  );
}

/** Context used to score crop suitability (all optional). */
export interface CropContext {
  season?: string;
  soilType?: string;
  /** Approx ambient/minimum temperature (°C) if known. */
  temperatureC?: number;
  /** True when irrigation is not available (favours low-water crops). */
  waterLimited?: boolean;
}

export interface CropSuitability {
  crop: CropProfile;
  /** 0–100 rule-based suitability score. */
  score: number;
  /** Human explanation of why this score was reached. */
  rationale: string;
  /** Whether the crop matches the given season. */
  matchesSeason: boolean;
  matchesSoil: boolean;
  matchesWater: boolean;
}

/** Normalizes free-text season into a canonical name. */
export function normalizeSeason(
  value: string | undefined,
): CropSeason | undefined {
  if (!value) return undefined;
  const v = value.toLowerCase();
  if (v.includes("kharif") || v.includes("monsoon")) return "kharif";
  if (v.includes("rabi") || v.includes("winter")) return "rabi";
  if (v.includes("zaid") || v.includes("summer")) return "zaid";
  return undefined;
}

/**
 * Rule-based crop suitability scoring against an optional context.
 *
 * Scores start at 50 and adjust for season, soil and water fit. This is a
 * heuristic recommendation (tagged "ai-reasoning"), NOT a validated model.
 * Returns matches for every crop, sorted best-first.
 */
export function suitCrops(context: CropContext): CropSuitability[] {
  const season = normalizeSeason(context.season);
  const soilType = context.soilType ? context.soilType.toLowerCase() : "";

  const results = Object.values(CROPS).map((crop) => {
    let score = 50;
    const matchesSeason = season ? crop.seasons.includes(season) : true;
    let matchesSoil = true;
    if (soilType) {
      matchesSoil = crop.soils.some(
        (s) =>
          soilType.includes(s) ||
          s.includes(soilType) ||
          soilType.split("-").some((t) => s.includes(t)),
      );
      if (!matchesSoil) score -= 15;
    }
    let matchesWater = true;
    if (context.waterLimited) {
      matchesWater = crop.waterNeed !== "high";
      if (!matchesWater) score -= 15;
    }
    if (context.temperatureC !== undefined) {
      const outOfRange =
        context.temperatureC < crop.idealTempC.min ||
        context.temperatureC > crop.idealTempC.max;
      if (outOfRange) score -= 10;
      else score += 5;
    }
    score += matchesSeason ? 10 : -15;

    const bits: string[] = [];
    if (season)
      bits.push(matchesSeason ? `suits ${season}` : `not a ${season} crop`);
    if (context.soilType)
      bits.push(
        matchesSoil
          ? `suits ${context.soilType}`
          : `poor for ${context.soilType}`,
      );
    if (context.waterLimited)
      bits.push(matchesWater ? "low water need" : "high water need");
    if (bits.length === 0) bits.push("no filtering context provided");

    return {
      crop,
      score: Math.max(0, Math.min(99, score)),
      rationale: bits.join("; "),
      matchesSeason,
      matchesSoil,
      matchesWater,
    };
  });

  return results.sort((a, b) => b.score - a.score);
}

/** Returns the top-N most suitable crops (best effort). */
export function recommendCrops(context: CropContext, topN = 3) {
  return suitCrops(context).slice(0, topN);
}
