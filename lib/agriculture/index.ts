/**
 * Agriculture Intelligence — module barrel.
 *
 * Exposes the whole agriculture decision-support vertical to the rest of DBI
 * (chat agents, tools, API routes, the dashboard) through one import.
 */
export type {
  AgriDataCategory,
  AlertSeverity,
  AgriSource,
  AgriAlert,
  FarmerContext,
} from "./types";

export { getAgricultureIntel, getWeather } from "./intel";
export type { AgricultureIntelInput, AgricultureIntel } from "./intel";

export {
  CROPS,
  getCrop,
  recommendCrops,
  suitCrops,
  normalizeSeason,
  getCrop as getCropProfile,
} from "./crops";
export type {
  CropProfile,
  CropContext,
  CropSuitability,
  CropSeason,
  WaterNeed,
} from "./crops";

export {
  SOILS,
  getSoil,
  isSoilSuitableForCrop,
  nutrientsForSoil,
  describeSoil,
} from "./soil";
export type { SoilProfile } from "./soil";

export {
  getWeather as fetchWeather,
  forecastRainMm,
  forecastMaxC,
} from "./weather";
export type { WeatherSnapshot, WeatherInput } from "./weather";

export { recommendIrrigation } from "./irrigation";
export type {
  IrrigationInput,
  IrrigationRecommendation,
  IrrigationDecision,
} from "./irrigation";

export {
  PEST_DISEASES,
  pestRiskForCrop,
  formatPestKnowledge,
} from "./pestDisease";
export type { PestDiseaseInfo } from "./pestDisease";

export { estimateYield } from "./yieldModel";
export type { YieldEstimateInput, YieldEstimate } from "./yieldModel";

export { getMarketInfo } from "./market";
export type { MarketInfo } from "./market";

export { AGRI_SCHEMES, listSchemes, getScheme, formatSchemes } from "./schemes";
export type { AgriScheme } from "./schemes";

export {
  parseFarmerContext,
  missingContext,
  formatFarmerContext,
  STATE_LOCATIONS,
} from "./farmerContext";

export { evaluateWeatherAlerts } from "./alerts";

export { classifyIntent } from "./intent";
export type { IntentResult, AgriIntent } from "./intent";
