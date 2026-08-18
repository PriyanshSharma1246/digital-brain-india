/**
 * Alert evaluation for Agriculture.
 *
 * Alerts are ALWAYS derived from real inputs (live weather). No alert is ever
 * fabricated. When live data is unavailable, no weather-based alerts fire.
 */
import type { AgriAlert } from "./types";
import type { WeatherSnapshot } from "./weather";

export interface AlertedForecastDay {
  date: string;
  highC?: number;
  rainMm?: number;
}

/** Thresholds (rule-based). */
const HEAVY_RAIN_MM = 60;
const MODERATE_RAIN_MM = 30;
const HEATWAVE_C = 40;
const HEAT_ALERT_C = 35;

/**
 * Turns a live weather snapshot into agriculture alerts.
 * Never emits alerts when weather is not live.
 */
export function evaluateWeatherAlerts(
  weather: WeatherSnapshot,
  location?: string,
): AgriAlert[] {
  if (!weather.live || !weather.forecast) return [];

  const alerts: AgriAlert[] = [];
  const now = Date.now();

  for (const day of weather.forecast) {
    const ts = now;
    const id = `agri-${day.date}`;

    if (day.rainMm !== undefined && day.rainMm >= HEAVY_RAIN_MM) {
      alerts.push({
        id: `${id}-heavy-rain`,
        title: "Heavy rainfall expected",
        message: `~${Math.round(day.rainMm)} mm rain is forecast on ${day.date}. Risk of waterlogging and sowing damage for sensitive crops.`,
        severity: "warning",
        location,
        timestamp: ts,
        basis: "data",
        source: { name: "Open-Meteo / IMD", url: "https://mausam.imd.gov.in" },
        recommendedAction:
          "Ensure field drainage; delay irrigation; protect harvested/spread grain.",
      });
    } else if (day.rainMm !== undefined && day.rainMm >= MODERATE_RAIN_MM) {
      alerts.push({
        id: `${id}-rain`,
        title: "Moderate rain expected",
        message: `~${Math.round(day.rainMm)} mm rain is forecast on ${day.date}.`,
        severity: "watch",
        location,
        timestamp: ts,
        basis: "data",
        source: { name: "Open-Meteo / IMD", url: "https://mausam.imd.gov.in" },
        recommendedAction: "Check field drainage; adjust irrigation schedule.",
      });
    }

    if (day.highC !== undefined && day.highC >= HEATWAVE_C) {
      alerts.push({
        id: `${id}-heatwave`,
        title: "Heatwave conditions",
        message: `Temperatures may reach ~${Math.round(day.highC)}°C on ${day.date}. Heat stress can affect flowering/grain fill.`,
        severity: "warning",
        location,
        timestamp: ts,
        basis: "data",
        source: { name: "Open-Meteo / IMD", url: "https://mausam.imd.gov.in" },
        recommendedAction:
          "Provide irrigation/shade to sensitive crops; avoid midday field operations.",
      });
    } else if (day.highC !== undefined && day.highC >= HEAT_ALERT_C) {
      alerts.push({
        id: `${id}-heat`,
        title: "High temperatures",
        message: `High temp of ~${Math.round(day.highC)}°C forecast on ${day.date}.`,
        severity: "watch",
        location,
        timestamp: ts,
        basis: "data",
        source: { name: "Open-Meteo / IMD", url: "https://mausam.imd.gov.in" },
        recommendedAction: "Monitor moisture; water stress-sensitive crops.",
      });
    }
  }

  return alerts;
}
