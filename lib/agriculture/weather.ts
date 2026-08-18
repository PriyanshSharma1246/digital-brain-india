/**
 * Weather Intelligence.
 *
 * Uses the existing live weather connector (Open-Meteo / IMD data) and never
 * fabricates live weather. When the location can't be resolved or the source
 * is unreachable, the module returns an explicit "unavailable" result so the
 * caller can say so rather than invent numbers.
 */
import {
  getStructuredWeather,
  type StructuredWeather,
} from "@/lib/connectors/weatherConnector";
import type { AgriSource } from "./types";

export interface WeatherSnapshot {
  location: string;
  /** Current conditions (present only when the live source returned data). */
  current?: {
    tempC?: number;
    condition?: string;
    humidityPct?: number;
    windKmh?: number;
  };
  /** Short forecast (each day present only when live data is available). */
  forecast?: Array<{
    date: string;
    highC?: number;
    lowC?: number;
    rainMm?: number;
    condition?: string;
  }>;
  /** Whether this reflects real live data (true) or an unavailable status. */
  live: boolean;
  source?: AgriSource;
  /** Present only when live=null / resolve failed. */
  unavailableReason?: string;
}

export interface WeatherInput {
  /** Free-text location (city / district). */
  location: string;
}

/**
 * Returns a live weather snapshot, or an explicit "unavailable" result.
 * Never fabricates numbers.
 */
export async function getWeather(
  input: WeatherInput,
): Promise<WeatherSnapshot> {
  const location = (input.location || "").trim();
  if (!location) {
    return {
      location: "Unknown",
      live: false,
      unavailableReason: "No location was provided.",
    };
  }

  const structured: StructuredWeather | null =
    await getStructuredWeather(location);
  if (
    !structured ||
    !structured.live ||
    (!structured.current && !structured.forecast)
  ) {
    return {
      location,
      live: false,
      unavailableReason: `Live weather data was not available for "${location}". Keep answers general and clearly say live data is missing.`,
    };
  }

  return {
    location: structured.location || location,
    current: structured.current,
    forecast: structured.forecast,
    live: true,
    source: {
      name: "Open-Meteo / India Meteorological Department (IMD)",
      url: "https://mausam.imd.gov.in",
    },
  };
}

/** Convenience: whether the forecast shows meaningful rain on `dayOffset` (0 = today). */
export function forecastRainMm(
  weather: WeatherSnapshot,
  dayOffset = 0,
): number | null {
  const day = weather.forecast?.[dayOffset];
  if (!day || day.rainMm === undefined) return null;
  return day.rainMm;
}

/** Convenience: max temperature for a given day (null when unavailable). */
export function forecastMaxC(
  weather: WeatherSnapshot,
  dayOffset = 0,
): number | null {
  const day = weather.forecast?.[dayOffset];
  return day && day.highC !== undefined ? day.highC : null;
}
