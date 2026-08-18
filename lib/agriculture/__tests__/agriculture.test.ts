import {
  getCrop,
  recommendCrops,
  suitCrops,
  normalizeSeason,
  CROPS,
} from "../crops";
import { recommendIrrigation } from "../irrigation";
import { getSoil, isSoilSuitableForCrop } from "../soil";
import { estimateYield } from "../yieldModel";
import { getMarketInfo } from "../market";
import { getScheme, listSchemes } from "../schemes";
import { parseFarmerContext, missingContext } from "../farmerContext";
import { evaluateWeatherAlerts } from "../alerts";
import type { WeatherSnapshot } from "../weather";

/** A minimal live WeatherSnapshot used to exercise rule logic (no network). */
function liveWeather(forecast: WeatherSnapshot["forecast"]): WeatherSnapshot {
  return {
    location: "Testville",
    live: true,
    forecast,
    current: { tempC: 20, condition: "Clear" },
    source: { name: "Test IMD" },
  };
}

describe("crop intelligence", () => {
  it("looks up a crop by alias", () => {
    expect(getCrop("gehu")?.name).toBe("Wheat");
    expect(getCrop("wheat")?.id).toBe("wheat");
    expect(getCrop("unknown-crop")).toBeNull();
  });

  it("scores season suitability (wheat suits rabi)", () => {
    const results = suitCrops({ season: "rabi" });
    const wheat = results.find((r) => r.crop.id === "wheat");
    expect(wheat?.matchesSeason).toBe(true);
    const rice = results.find((r) => r.crop.id === "rice");
    expect(rice?.score).toBeLessThan(80);
  });

  it("recommends a low-water crop when irrigation is limited", () => {
    const ids = recommendCrops({ waterLimited: true }, 20).map(
      (r) => r.crop.id,
    );
    // High-water crops must be deprioritized: kept out of the top recommendations.
    expect(ids.slice(0, 5)).not.toContain("rice");
    expect(ids.slice(0, 5)).not.toContain("sugarcane");
    // Low-water crops must rank above the high-water crops.
    expect(ids.indexOf("millet")).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf("millet")).toBeLessThan(ids.indexOf("rice"));
  });

  it("normalizes free-text seasons", () => {
    expect(normalizeSeason("kharif")).toBe("kharif");
    expect(normalizeSeason("winter sowing")).toBe("rabi");
    expect(normalizeSeason("summer")).toBe("zaid");
    expect(normalizeSeason(undefined)).toBeUndefined();
  });

  it("has a non-empty curated reference dataset", () => {
    expect(Object.keys(CROPS).length).toBeGreaterThan(10);
  });
});

describe("soil intelligence", () => {
  it("matches cotton to black soil and wheat to alluvial", () => {
    const cotton = getCrop("cotton");
    const wheat = getCrop("wheat");
    expect(isSoilSuitableForCrop("black", cotton)).toBe(true);
    expect(isSoilSuitableForCrop("alluvial", wheat)).toBe(true);
    expect(isSoilSuitableForCrop("red", wheat)).toBe(false);
  });

  it("returns a soil profile or null", () => {
    expect(getSoil("alluvial")?.name).toBe("Alluvial");
    expect(getSoil("nope")).toBeNull();
  });
});

describe("irrigation decision support", () => {
  it("advises delay when rain is forecast", () => {
    const result = recommendIrrigation({
      crop: "wheat",
      weather: liveWeather([
        { date: "2025-01-01", highC: 18, rainMm: 12 },
        { date: "2025-01-02", highC: 20, rainMm: 0 },
      ]),
      dayOffset: 0,
    });
    expect(result.decision).toBe("delay-irrigation");
    expect(result.basis.weather).toBe("data");
  });

  it("advises irrigation for a high-water crop with no rain", () => {
    const result = recommendIrrigation({
      crop: "rice",
      weather: liveWeather([{ date: "2025-01-01", highC: 22, rainMm: 0 }]),
      dayOffset: 0,
    });
    expect(result.decision).toBe("irrigate");
    expect(result.rainMm).toBe(0);
  });

  it("is cautious (no fabrication) when live weather is unavailable", () => {
    const result = recommendIrrigation({
      crop: "wheat",
      weather: { location: "X", live: false, unavailableReason: "No data" },
      dayOffset: 0,
    });
    expect(result.decision).toBe("caution");
    expect(result.basis.weather).toBe("unavailable");
  });
});

describe("yield estimate (honest labelling)", () => {
  it("never claims a validated model and returns a prediction label", () => {
    const estimate = estimateYield({ crop: "wheat", soilType: "alluvial" });
    expect(estimate).not.toBeNull();
    expect(estimate?.isValidatedModel).toBe(false);
    expect(estimate?.basis).toBe("prediction");
    expect(estimate?.disclaimer).toContain("NOT");
  });

  it("returns null for an unknown crop", () => {
    expect(estimateYield({ crop: "not-a-crop" })).toBeNull();
  });
});

describe("market (never invents prices)", () => {
  it("reports unavailable instead of fabricating a price", async () => {
    const info = await getMarketInfo("wheat");
    expect(info.available).toBe(false);
    expect(info.price).toBeUndefined();
    expect(info.note).toMatch(/not currently available/);
  });
});

describe("schemes (verify eligibility)", () => {
  it("lists schemes with an eligibility caveat", () => {
    const schemes = listSchemes();
    expect(schemes.length).toBeGreaterThan(0);
    expect(schemes[0]!.eligibilityCaveat).toMatch(/verify/i);
  });

  it("looks up PM-KISAN", () => {
    expect(getScheme("pm-kisan")?.name).toBe("PM-KISAN");
  });
});

describe("farmer context detection", () => {
  it("extracts location, crop and season from a query", () => {
    const ctx = parseFarmerContext(
      "Should I irrigate my wheat in Ludhiana this rabi season?",
    );
    expect(ctx.location).toBe("Ludhiana");
    expect(ctx.crops).toContain("wheat");
    expect(ctx.season).toBe("rabi");
  });

  it("works when context is missing and flags what to ask", () => {
    const ctx = parseFarmerContext("hello");
    expect(ctx.location).toBeUndefined();
    const missing = missingContext("hello");
    expect(missing).toContain("location (city or district)");
    expect(missing).toContain("crop");
  });
});

describe("alerts (never fabricated)", () => {
  it("emits no alerts when weather is not live", () => {
    expect(
      evaluateWeatherAlerts({ location: "X", live: false }, "Ludhiana"),
    ).toEqual([]);
  });

  it("emits a heavy-rain alert from live data", () => {
    const alerts = evaluateWeatherAlerts(
      liveWeather([{ date: "2025-01-01", highC: 20, rainMm: 70 }]),
      "Ludhiana",
    );
    expect(alerts.length).toBeGreaterThan(0);
    expect(
      alerts.some(
        (a) => a.severity === "warning" && a.title.includes("Heavy rainfall"),
      ),
    ).toBe(true);
    expect(alerts.every((a) => a.basis === "data")).toBe(true);
  });
});
