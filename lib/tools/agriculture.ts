/**
 * Agriculture Intelligence Tool (Intent-Aware).
 *
 * When the Agriculture agent runs, this tool executes the Agriculture
 * decision-support pipeline (live weather, rule-based irrigation advice,
 * crop suitability, pest risk, yield estimate, market availability,
 * schemes, alerts) and returns a trust-labelled summary.
 *
 * Key improvement: the tool now classifies the user's INTENT before
 * computing anything, so it only produces and formats the sections that
 * are relevant to what the user actually asked. Missing context is
 * surfaced as a concise clarification request rather than a full report.
 *
 * Enabled ONLY for the "agriculture" agent so it never shadows universal
 * tools for other agents.
 */
import type { Tool, ToolResult } from "./types";
import {
  getAgricultureIntel,
  getCrop,
  getScheme,
  listSchemes,
  pestRiskForCrop,
  getSoil,
  estimateYield,
  getMarketInfo,
} from "@/lib/agriculture";
import type {
  AgriScheme,
  PestDiseaseInfo,
} from "@/lib/agriculture";
import {
  classifyIntent,
  type IntentResult,
} from "@/lib/agriculture/intent";

const AGRI_KEYWORDS = [
  "crop", "farmer", "agriculture", "farming", "kisan", "irrigat",
  "soil", "fertil", "pest", "disease", "yield", "harvest",
  "wheat", "rice", "paddy", "cotton", "sugarcane", "groundnut",
  "soybean", "mustard", "maize", "millet", "bajra", "tomato",
  "potato", "mandi", "market price", "pm-kisan", "kcc", "pmfby",
  "scheme", "rain", "weather", "forecast",
];

function looksLikeAgricultureQuery(input: string): boolean {
  const text = input.toLowerCase();
  return AGRI_KEYWORDS.some((kw) => text.includes(kw));
}

/** Maps a trust basis to a short uppercase label. */
function trust(basis: string): string {
  const m: Record<string, string> = {
    fact: "FACT", data: "DATA", prediction: "PREDICTION",
    "ai-reasoning": "AI-REASONING", recommendation: "RECOMMENDATION",
  };
  return m[basis] ?? basis.toUpperCase();
}

function roundVal(n: number | undefined): string {
  return n !== undefined ? `${Math.round(n)}` : "—";
}

function formatWeatherBrief(w: any): string {
  if (!w.live || (!w.current && !w.forecast))
    return `(${trust("data")} — UNAVAILABLE) ${w.unavailableReason ?? "Live weather data unavailable."}`;
  const parts: string[] = [];
  if (w.current) {
    const c: string[] = [];
    if (w.current.tempC !== undefined) c.push(`${Math.round(w.current.tempC)}°C`);
    if (w.current.condition) c.push(w.current.condition);
    if (w.current.humidityPct !== undefined) c.push(`humidity ${w.current.humidityPct}%`);
    if (w.current.windKmh !== undefined) c.push(`wind ${Math.round(w.current.windKmh)} km/h`);
    if (c.length) parts.push(`Currently: ${c.join(", ")}`);
  }
  if (w.forecast && w.forecast.length > 0) {
    const day = w.forecast[0];
    const f: string[] = [];
    if (day.highC !== undefined) f.push(`hi ${roundVal(day.highC)}°C`);
    if (day.lowC !== undefined) f.push(`lo ${roundVal(day.lowC)}°C`);
    if (day.rainMm !== undefined) f.push(`${day.rainMm} mm rain`);
    if (day.condition) f.push(day.condition);
    parts.push(`Today: ${f.join(", ")}`);
  }
  const src = w.source?.name ?? "Open-Meteo / IMD";
  return `(${trust("data")} — ${src}) ${parts.join("; ")}`;
}

/** Format output when the user asks to identify a crop from an image. */
function formatCropIdentification(): string {
  return `[Intent: crop identification] The user asked to identify the crop/plant from an uploaded image. Analyze the image to identify the likely crop. If identification is uncertain, say "Likely crop: <name>. Confidence: moderate." Do not present the identification as guaranteed fact.`;
}

/** Formats a concise clarification when critical context is missing. */
function formatMissingInfo(intent: IntentResult): string {
  const intentLabel = intent.intent.replace("_", " ");
  const asks: string[] = [];
  if (intent.missing.includes("crop")) asks.push("which crop you're asking about");
  if (intent.missing.includes("location (city or district)")) asks.push("your district/state");
  if (intent.missing.includes("location (city/district) or season")) asks.push("your district/state or the season you're planting in");
  const ask = asks.length > 0
    ? `I can help, but I need to know ${asks.join(" and ")}.`
    : "I can help, but I need a bit more context — please tell me your location and crop.";
if (intent.intent === "market" && intent.missing.includes("crop")) {
    const loc = intent.location ? ` for ${intent.location}` : "";
    return `[Intent: market] Do you want today's mandi price${loc} for a specific crop, such as soybean, wheat, garlic, or onion?`;
  }
  return `[Intent: ${intentLabel}] ${ask}`;
}

/** Formats scheme information concisely. */
function formatSchemesOutput(intent: IntentResult): string {
  const scheme = intent.crop ? getScheme(intent.crop) : undefined;
  const schemes = scheme ? [scheme] : listSchemes();
  if (schemes.length === 0) return `[Intent: schemes] No matching agriculture schemes found.`;
  if (intent.detailLevel === "detailed") {
    return schemes.map((s: AgriScheme) =>
      `${trust("fact")} ${s.name} (${s.fullName})\nSummary: ${s.summary}\nBenefits: ${s.benefits.join("; ")}\nSource: ${s.source.name} — ${s.source.url ?? "visit official portal"}\nNote: ${s.eligibilityCaveat}`
    ).join("\n\n");
  }
  const top = schemes[0]!;
  return `[Intent: schemes] ${trust("fact")} ${top.name} (${top.fullName}): ${top.summary}\nBenefits: ${top.benefits.join("; ")}. Source: ${top.source.name} (${top.source.url ?? "official portal"}). Verify eligibility on the official portal.`;
}
﻿/** Formats pest/disease information concisely for a crop. */
function formatPestsOutput(intent: IntentResult): string {
  const crop = intent.crop;
  const pests = pestRiskForCrop(crop);
  if (pests.length === 0)
    return `[Intent: pest/disease] No specific pest/disease records for ${crop ?? "this crop"} in the reference set.`;
  if (intent.detailLevel === "detailed") {
    return pests
      .map(
        (p: PestDiseaseInfo) =>
          `${p.name} (${p.affectedCrops.join(", ")}):\n` +
          `Symptoms: ${p.symptoms}\n` +
          `Prevention: ${p.prevention}\n` +
          `Treatment: ${p.treatment}\n` +
          `Source: ${p.source.name}`,
      )
      .join("\n\n");
  }
  const names = pests.map((p: PestDiseaseInfo) => p.name);
  const keySymptoms = pests
    .map((p: PestDiseaseInfo) => p.symptoms.split(".")[0])
    .join("; ");
  return (
    `[Intent: pest/disease] ${trust("prediction")} For ${crop ?? "your crop"}, watch for: ${names.join(", ")}.\n` +
    `Key symptoms: ${keySymptoms}.\n` +
    `Note: This is reference symptom info, not a field diagnosis. Describe specific symptoms or upload a photo for a more targeted suggestion.`
  );
}

/** Formats soil information concisely. */
function formatSoilOutput(intent: IntentResult): string {
  const soilType = intent.soilType;
  if (soilType) {
    const soil = getSoil(soilType);
    if (soil)
      return (
        `[Intent: soil] ${trust("fact")} ${soil.name} soil - ${soil.description}\n` +
        `Nutrients: ${soil.nutrients.join(", ")}. Suitable for: ${soil.suitedCrops.join(", ")}. Drainage: ${soil.drainage}.`
      );
    return `[Intent: soil] Soil type "${soilType}" not found.`;
  }
  if (intent.crop) {
    const profile = getCrop(intent.crop);
    if (profile)
      return `[Intent: soil] ${trust("fact")} ${profile.name} grows best in: ${profile.soils.join(", ")}. Type: ${profile.type}, water need: ${profile.waterNeed}.`;
    return `[Intent: soil] Crop "${intent.crop}" not found in the reference set.`;
  }
  return `[Intent: soil] Tell me which crop or soil type you'd like to know about.`;
}

/** Formats yield estimate concisely for a crop. */
function formatYieldOutput(intent: IntentResult): string {
  const crop = intent.crop;
  if (!crop) return `[Intent: yield] Please specify which crop you want a yield estimate for.`;
  const estimate = estimateYield({ crop, soilType: intent.soilType });
  if (!estimate) return `[Intent: yield] No yield reference data available for "${crop}".`;
  return (
    `[Intent: yield] ${trust("prediction")} ${estimate.crop}: estimated ${estimate.estimateTPerHa} t/ha (reference: ${estimate.referenceTPerHa} t/ha).\n` +
    `${estimate.rationale}\n` +
    `Note: ${estimate.disclaimer}`
  );
}

/** Formats market information concisely for a crop. */
async function formatMarketOutput(intent: IntentResult): Promise<string> {
  const crop = intent.crop;
  if (!crop) return `[Intent: market] Please specify which crop you want market price for.`;
  const loc = intent.location ? ` in ${intent.location}` : "";
  const market = await getMarketInfo(crop);
  if (market.available && market.price)
    return `[Intent: market] ${trust(market.basis)} ${crop}: ${market.price.price} ${market.price.currency} per ${market.price.unit} (as of ${market.price.asOn ?? "N/A"}). Source: ${market.source?.name ?? "market data"}.`;
  return `[Intent: market] ${trust("fact")} Live market prices are not currently available for ${crop}${loc}. ${market.note}\n[SPECIAL RESPONSE RULE] If no live price source is connected, tell the user live mandi prices aren't currently available and do NOT invent, estimate, or recall specific rupee prices (report no old dated figures as today's rate).`;
}

/** Formats general crop information concisely. */
function formatGeneralInfoOutput(intent: IntentResult): string {
  const crop = intent.crop;
  if (!crop) return `[Intent: general info] Tell me which crop you'd like to know about (e.g., maize, wheat, rice).`;
  const profile = getCrop(crop);
  if (!profile) return `[Intent: general info] Crop "${crop}" not found in the reference set.`;
  if (intent.detailLevel === "detailed")
    return `${trust("fact")} ${profile.name} (${profile.type}) - Seasons: ${profile.seasons.join(", ")} | Duration: ${profile.growingPeriodDays.min}-${profile.growingPeriodDays.max} days | Water: ${profile.waterNeed} | Ideal temp: ${Math.round(profile.idealTempC.min)}-${Math.round(profile.idealTempC.max)}C | Soils: ${profile.soils.join(", ")} | Ref yield: ${profile.referenceYieldTPerHa} t/ha. ${profile.note}`;
  return `${trust("fact")} ${profile.name} (${profile.type}) - grown in ${profile.seasons.join(", ")} season, ${profile.growingPeriodDays.min}-${profile.growingPeriodDays.max} days, ${profile.waterNeed} water. Ref yield: ${profile.referenceYieldTPerHa} t/ha. ${profile.note}`;
}

﻿
/**
 * Dispatches to the correct intent-specific formatter.
 * For intents that need live weather (weather, irrigation, crop recommendation),
 * uses getAgricultureIntel; for others, calls individual modules directly.
 */
async function formatByIntent(input: string, intent: IntentResult): Promise<string> {
  switch (intent.intent) {
    case "schemes":
      return formatSchemesOutput(intent);
    case "pest_disease":
      return formatPestsOutput(intent);
    case "soil":
      return formatSoilOutput(intent);
    case "yield":
      return formatYieldOutput(intent);
    case "market":
      return await formatMarketOutput(intent);
    case "general_info":
      return formatGeneralInfoOutput(intent);
    case "weather":
    case "irrigation_decision":
    case "crop_recommendation":
      return await formatIntelByIntent(input, intent);
    default:
      return `[Intent: ${intent.intent}] No formatter available.`;
  }
}

/** Builds concise, intent-aware output from a full AgricultureIntel payload. */
async function formatIntelByIntent(input: string, intent: IntentResult): Promise<string> {
  const intel = await getAgricultureIntel({ query: input });
  const cropName = intel.resolved.crop?.name ?? intent.crop ?? "the crop";

  switch (intent.intent) {
    case "weather": {
      const w = intel.weather;
      if (!w.live || (!w.current && !w.forecast))
        return `[Intent: weather] ${trust("data")} - ${w.unavailableReason ?? "Live weather data unavailable for this location."}`;
      const parts: string[] = [];
      if (w.current) {
        const c: string[] = [];
        if (w.current.tempC !== undefined) c.push(`${Math.round(w.current.tempC)}°C`);
        if (w.current.condition) c.push(w.current.condition);
        if (w.current.humidityPct !== undefined) c.push(`humidity ${w.current.humidityPct}%`);
        if (w.current.windKmh !== undefined) c.push(`wind ${Math.round(w.current.windKmh)} km/h`);
        if (c.length) parts.push(`Currently: ${c.join(", ")}`);
      }
      if (w.forecast && w.forecast.length > 0) {
        if (intent.detailLevel === "detailed")
          parts.push("Forecast:\n" + w.forecast.slice(0, 5).map((d) =>
            `${d.date}: hi ${roundVal(d.highC)}°C / lo ${roundVal(d.lowC)}°C / ${d.rainMm ?? "—"} mm rain${d.condition ? ` (${d.condition})` : ""}`
          ).join("\n"));
        else {
          const day = w.forecast[0];
          const f: string[] = [];
          if (day.highC !== undefined) f.push(`${Math.round(day.highC)}°C high`);
          if (day.lowC !== undefined) f.push(`${Math.round(day.lowC)}°C low`);
          if (day.rainMm !== undefined) f.push(`${day.rainMm} mm rain`);
          if (day.condition) f.push(day.condition);
          if (f.length) parts.push(`Today: ${f.join(", ")}`);
        }
      }
      const src = w.source?.name ?? "Open-Meteo / IMD";
      return `[Intent: weather] ${trust("data")} - ${src} | ${parts.join(" | ")}`;
    }

    case "irrigation_decision": {
      const irr = intel.irrigation;
      const decision = irr.decision;
      let rec: string;
      if (decision === "irrigate") rec = `${trust("recommendation")} Irrigate ${cropName}. ${irr.message}`;
      else if (decision === "delay-irrigation") rec = `${trust("recommendation")} Delay irrigation. ${irr.message}`;
      else if (decision === "no-irrigation-needed") rec = `${trust("recommendation")} No urgent irrigation needed. ${irr.message}`;
      else rec = `${trust("recommendation")} ${irr.message}`;
      const weatherPart = formatWeatherBrief(intel.weather);
      if (intent.detailLevel === "detailed") {
        const caveatStr = irr.caveats.length ? ` Caveats: ${irr.caveats.join("; ")}.` : "";
        const alerts = intel.alerts.map((a: any) => `[${a.severity}] ${a.title}: ${a.message}${a.recommendedAction ? ` Action: ${a.recommendedAction}` : ""}`).join(" | ");
        return `[Intent: irrigation] ${rec}\n${weatherPart}${caveatStr}${alerts ? `\nAlerts: ${alerts}` : ""}`;
      }
      return `[Intent: irrigation] ${rec}\n${weatherPart}`;
    }

    case "crop_recommendation": {
      const crops = intel.cropRecommendations.slice(0, intent.detailLevel === "detailed" ? 5 : 3);
      const loc = intel.resolved.location ?? "your area";
      const season = intent.season ?? intel.resolved.farmerContext.season;
      if (crops.length === 0)
        return `[Intent: crop recommendation] Please provide more context (location, soil, season).`;
      if (intent.detailLevel === "detailed")
        return `${trust("ai-reasoning")} Top crops for ${loc}${season ? ` (${season} season)` : ""}:\n` +
          crops.map((c) => `• ${c.crop.name}: suitability ${c.score}/100 - ${c.rationale}. Ref yield: ${c.crop.referenceYieldTPerHa} t/ha.`).join("\n");
      const top = crops[0]!;
      const second = crops[1];
      return `${trust("recommendation")} For ${loc}${season ? ` (${season} season)` : ""}: ${top.crop.name} is the top match (${top.score}/100). ${second ? `${second.crop.name} and ${crops.slice(2).map((c) => c.crop.name).join(", ")} are also suitable.` : ""} Water needs: ${crops.slice(0, 3).map((c) => `${c.crop.name} (${c.crop.waterNeed})`).join(", ")}.`;
    }

    default:
      return `[Intent: ${intent.intent}] No formatter available.`;
  }
}

async function execute(input: string): Promise<ToolResult> {
  const started = performance.now();
  const intent = classifyIntent(input);

  // 1. Crop identification - no intel computation; image analysis by the LLM
  if (intent.intent === "crop_identification") {
    return {
      success: true,
      toolId: "agriculture",
      output: formatCropIdentification(),
      executionTime: performance.now() - started,
      metadata: {
        label: "🌾 Agriculture Intelligence",
        summary: "Crop identification from image",
        data: { intent: "crop_identification", imageNeeded: true },
      },
    };
  }

  // 2. Missing critical info - ask concisely
  if (intent.missing.length > 0) {
    return {
      success: true,
      toolId: "agriculture",
      output: formatMissingInfo(intent),
      executionTime: performance.now() - started,
      metadata: {
        label: "🌾 Agriculture Intelligence",
        summary: "Clarification needed",
        data: { intent: intent.intent, missing: intent.missing },
      },
    };
  }

  // 3. Compute relevant intel based on intent
  const output = await formatByIntent(input, intent as any);

  return {
    success: true,
    toolId: "agriculture",
    output,
    executionTime: performance.now() - started,
    metadata: {
      label: "🌾 Agriculture Intelligence",
      summary: `Agriculture intelligence (${intent.intent})`,
      source: "Open-Meteo / IMD + Agriculture reference knowledge",
      data: { intent: intent.intent, detailLevel: intent.detailLevel },
    },
  };
}

export const agricultureTool: Tool = {
  id: "agriculture",
  name: "Agriculture Intelligence",
  description: "Crop/soil/irrigation decision support using live weather and agriculture reference knowledge.",
  enabledAgents: ["agriculture"],
  inputSchema: {
    type: "string",
    description: "Farmer question (crop, location, irrigation, weather, schemes...).",
  },
  canHandle: (input: string) => {
    try {
      return looksLikeAgricultureQuery(input);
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
        toolId: "agriculture",
        output: "",
        executionTime: 0,
      };
    }
  },
};

export default agricultureTool;
