/**
 * Agriculture Intelligence — one composed pipeline.
 *
 * Given an optional query, location, crop and farmer context, this resolves
 * live weather, generates an irrigation recommendation, the top suitable
 * crops, pest/disease risk, a clearly-labelled yield estimate, market
 * availability, relevant schemes and any weather-based alerts.
 *
 * Every section carries trust labels so DBI never presents AI reasoning or a
 * prediction as verified data.
 */
import type { FarmerContext, AgriAlert } from "./types";
import { getWeather, type WeatherSnapshot } from "./weather";
import {
  recommendIrrigation,
  type IrrigationRecommendation,
} from "./irrigation";
import { recommendCrops, getCrop, type CropProfile } from "./crops";
import { parseFarmerContext, missingContext } from "./farmerContext";
import {
  pestRiskForCrop,
  formatPestKnowledge,
  type PestDiseaseInfo,
} from "./pestDisease";
import { estimateYield, type YieldEstimate } from "./yieldModel";
import { getMarketInfo, type MarketInfo } from "./market";
import { getScheme, listSchemes, type AgriScheme } from "./schemes";
import { evaluateWeatherAlerts } from "./alerts";

export interface AgricultureIntelInput {
  /** Original user query (used to auto-detect context). */
  query?: string;
  /** Explicit location (city/district). Overrides detection. */
  location?: string;
  /** Explicit crop name. Overrides detection. */
  crop?: string;
  /** Explicit farmer context. Overrides detection. */
  farmerContext?: FarmerContext;
  /** Forecast day to base irrigation advice on (0=today, 1=tomorrow). */
  irrigationDayOffset?: number;
}

export interface AgricultureIntel {
  resolved: {
    location?: string;
    crop?: CropProfile | null;
    farmerContext: FarmerContext;
    missing: string[];
  };
  weather: WeatherSnapshot;
  irrigation: IrrigationRecommendation;
  cropRecommendations: ReturnType<typeof recommendCrops>;
  pests: PestDiseaseInfo[];
  pestText: string;
  yieldEstimate: YieldEstimate | null;
  market: MarketInfo | null;
  schemes: AgriScheme[];
  alerts: AgriAlert[];
}

/** Composes the agriculture decision-support pipeline. */
export async function getAgricultureIntel(
  input: AgricultureIntelInput,
): Promise<AgricultureIntel> {
  const detected = input.query ? parseFarmerContext(input.query) : {};
  const farmerContext: FarmerContext = {
    ...detected,
    ...(input.farmerContext ?? {}),
  };
  const location =
    input.location?.trim() ||
    farmerContext.location ||
    (input.query ? undefined : undefined);
  const cropName = input.crop?.trim() || farmerContext.crops?.[0];

  const weather = await getWeather({ location: location ?? input.query ?? "" });
  const crop = cropName
    ? getCrop(cropName)
    : farmerContext.crops?.[0]
      ? getCrop(farmerContext.crops[0])
      : null;
  const cropLabel = crop?.name ?? cropName;

  const irrigation = recommendIrrigation({
    crop: cropLabel,
    weather,
    soilType: farmerContext.soilType,
    irrigationAvailable: farmerContext.irrigationAvailable,
    dayOffset: input.irrigationDayOffset ?? 1,
  });

  const temperatureC =
    weather.current?.tempC ?? weather.forecast?.[0]?.highC ?? undefined;
  const cropRecommendations = recommendCrops({
    season: farmerContext.season,
    soilType: farmerContext.soilType,
    temperatureC,
    waterLimited: farmerContext.irrigationAvailable === false,
  });

  const pests = cropName ? pestRiskForCrop(cropName) : [];
  const yieldEstimate = cropName
    ? estimateYield({
        crop: cropName,
        soilType: farmerContext.soilType,
        waterLimited: farmerContext.irrigationAvailable === false,
      })
    : null;

  const market = cropName ? await getMarketInfo(cropName) : null;
  const schemes = cropName
    ? [getScheme(cropName)].filter((s): s is AgriScheme => Boolean(s))
    : listSchemes();
  const alerts = evaluateWeatherAlerts(weather, location);

  const resolvedFarmerContext = farmerContext;

  return {
    resolved: {
      location,
      crop,
      farmerContext: resolvedFarmerContext,
      missing: missingContext(input.query),
    },
    weather,
    irrigation,
    cropRecommendations,
    pests,
    pestText: formatPestKnowledge(pests),
    yieldEstimate,
    market,
    schemes,
    alerts,
  };
}

export { getWeather } from "./weather";
