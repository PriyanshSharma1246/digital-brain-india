/**
 * Irrigation Intelligence — decision support combining crop + weather +
 * rainfall + soil + water availability.
 *
 * Rules are transparent and every verdict is tagged: live rain/temperature
 * data ("data") feed a rule-based recommendation ("recommendation"). When
 * live weather is missing, the module says so instead of guessing.
 */
import type { WeatherSnapshot } from "./weather";
import { getCrop, type WaterNeed } from "./crops";

export type IrrigationDecision =
  "irrigate" | "delay-irrigation" | "no-irrigation-needed" | "caution";

export interface IrrigationInput {
  /** Crop name (matched against the crop knowledge base). */
  crop?: string;
  /** Weather snapshot from the Weather Intelligence module. */
  weather: WeatherSnapshot;
  /** Optional soil type (used for context/reporting). */
  soilType?: string;
  /** Whether the farmer has irrigation infrastructure. */
  irrigationAvailable?: boolean;
  /** Which forecast day to base the decision on (0 = today, 1 = tomorrow). */
  dayOffset?: number;
}

export interface IrrigationRecommendation {
  decision: IrrigationDecision;
  /** Human-readable recommendation. */
  message: string;
  /** Basis labels so the UI can show FACT/DATA/PREDICTION/RECOMMENDATION. */
  basis: {
    weather: "data" | "unavailable";
    action: "recommendation";
  };
  /** Live rain expected on the decision day (mm), when available. */
  rainMm: number | null;
  /** Constraints / caveats. */
  caveats: string[];
  /** Source attribution when live data was the basis. */
  source?: { name: string; url?: string };
}

const RAIN_THRESHOLD_MM = 5; // rain above this counts as meaningful precipitation
const WATER_NEED_WEIGHT: Record<string, number> = {
  high: 2,
  medium: 1,
  low: 0,
};

/**
 * Rule-based irrigation guidance for a crop + live weather.
 */
export function recommendIrrigation(
  input: IrrigationInput,
): IrrigationRecommendation {
  const { weather, crop } = input;
  const dayOffset = input.dayOffset ?? 1; // default: decide for tomorrow
  const caveats: string[] = [];
  const source = weather.source;

  if (!weather.live || !weather.forecast || weather.forecast.length === 0) {
    return {
      decision: "caution",
      message:
        (weather.unavailableReason ?? "Live weather data is unavailable.") +
        " I cannot give a specific irrigation recommendation without a location's weather. Please provide a city or district.",
      basis: { weather: "unavailable", action: "recommendation" },
      rainMm: null,
      caveats: [
        ...caveats,
        "Recommendation withheld because live weather is unavailable.",
      ],
      source,
    };
  }

  const day = weather.forecast[dayOffset] ?? weather.forecast[0];
  const rainMm = day && day.rainMm !== undefined ? day.rainMm : null;
  const highC = day && day.highC !== undefined ? day.highC : null;

  if (rainMm === null && highC === null) {
    return {
      decision: "caution",
      message:
        "The weather forecast is incomplete for the chosen day, so only general irrigation guidance is provided.",
      basis: { weather: "data", action: "recommendation" },
      rainMm: null,
      caveats: [...caveats, "Forecast for the target day is incomplete."],
      source,
    };
  }

  const rainExpected = rainMm !== null && rainMm >= RAIN_THRESHOLD_MM;

  // Rule 1: meaningful rain expected -> delay / skip irrigation.
  if (rainExpected) {
    return {
      decision: "delay-irrigation",
      message:
        `Rain of ~${Math.round(rainMm!)} mm is forecast for ${day.date}. ` +
        `Consider delaying irrigation — the expected rain can supply crop water.`,
      basis: { weather: "data", action: "recommendation" },
      rainMm,
      caveats: [
        ...caveats,
        `Forecast rain ${Math.round(rainMm!)} mm exceeds the ${RAIN_THRESHOLD_MM} mm threshold.`,
      ],
      source,
    };
  }

  // Rule 2: no rain + high-water-need crop (or extreme heat) -> irrigate.
  const highHeat = highC !== null && highC >= 38;
  const waterNeed = crop ? cropWaterNeed(crop) : null;
  const needsWater = waterNeed
    ? (WATER_NEED_WEIGHT[waterNeed] ?? 1) >= 2
    : false;
  if ((needsWater || highHeat) && highHeat) {
    return {
      decision: "irrigate",
      message:
        `No meaningful rain is forecast for ${day.date} and high temperatures (${Math.round(highC!)}°C max) increase water stress.` +
        (crop
          ? ` ${capitalize(crop)} benefits from irrigation under these conditions.`
          : "") +
        (input.irrigationAvailable === false
          ? " Note: no irrigation infrastructure was reported."
          : ""),
      basis: { weather: "data", action: "recommendation" },
      rainMm: 0,
      caveats: [
        ...caveats,
        "Irrigation timing depends on actual local soil moisture.",
      ],
      source,
    };
  }

  if (needsWater) {
    return {
      decision: "irrigate",
      message: `No rain is forecast for ${day.date}. ${capitalize(crop ?? "the crop")} has a high water requirement, so irrigation is recommended.`,
      basis: { weather: "data", action: "recommendation" },
      rainMm: 0,
      caveats,
      source,
    };
  }

  // Rule 3: no rain, mild conditions -> light/general advice only.
  return {
    decision: "no-irrigation-needed",
    message:
      `No rain is forecast for ${day.date}, but temperatures (${highC !== null ? Math.round(highC) + "°C max" : "mild"}) ` +
      `do not indicate urgent water stress. Monitor soil moisture before irrigating.`,
    basis: { weather: "data", action: "recommendation" },
    rainMm: 0,
    caveats,
    source,
  };
}

function cropWaterNeed(crop: string): WaterNeed | null {
  return getCrop(crop)?.waterNeed ?? null;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
