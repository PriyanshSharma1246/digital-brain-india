"use client";

import { useCallback, useState } from "react";

/**
 * Agriculture Intelligence Dashboard.
 *
 * Extends the existing DBI dashboard with a farming decision-support view.
 * Calls the Agriculture Intelligence API and clearly labels each section's
 * trust category (DATA / PREDICTION / AI-REASONING / RECOMMENDATION / FACT).
 * Farmer context is persisted locally (per browser) so a returning farmer's
 * basics (location, crop, soil) are remembered.
 */

interface HarvestIntel {
  resolved: {
    location?: string | null;
    crop?: { id: string; name: string } | null;
    farmerContext: Record<string, unknown>;
    missing: string[];
  };
  weather: {
    live: boolean;
    location: string;
    current?: {
      tempC?: number;
      condition?: string;
      humidityPct?: number;
      windKmh?: number;
    };
    forecast?: Array<{
      date: string;
      highC?: number;
      lowC?: number;
      rainMm?: number;
      condition?: string;
    }>;
    unavailableReason?: string;
  };
  irrigation: {
    decision: string;
    message: string;
    basis: { weather: string; action: string };
    rainMm: number | null;
    caveats: string[];
  };
  cropRecommendations: Array<{
    crop: { name: string };
    score: number;
    rationale: string;
  }>;
  pests: Array<{
    name: string;
    affectedCrops: string[];
    symptoms: string;
    prevention: string;
    treatment: string;
  }>;
  pestText: string;
  yieldEstimate: null | {
    crop: string;
    estimateTPerHa: number;
    referenceTPerHa: number;
    disclaimer: string;
  };
  market: null | { crop: string; available: boolean; note: string };
  schemes: Array<{
    name: string;
    fullName: string;
    summary: string;
    source?: { name: string; url?: string };
  }>;
  alerts: Array<{
    id: string;
    severity: string;
    title: string;
    message: string;
    recommendedAction?: string;
  }>;
}

interface FarmerProfile {
  location: string;
  crop: string;
  soilType: string;
  season: string;
  irrigationAvailable: boolean;
}

const STORAGE_KEY = "dbi.agriculture.profile.v1";

const DEFAULT_PROFILE: FarmerProfile = {
  location: "",
  crop: "wheat",
  soilType: "",
  season: "rabi",
  irrigationAvailable: true,
};

const HINTS = [
  "Will it rain tomorrow and should I irrigate my wheat?",
  "Which crop suits my alluvial soil in the rabi season?",
  "How is the weather in Ludhiana for farming?",
  "Which government schemes apply to farmers?",
];

function severityStyle(severity: string): string {
  switch (severity) {
    case "warning":
      return "border-orange-500/40 bg-orange-500/10 text-orange-200";
    case "severe":
      return "border-red-500/40 bg-red-500/10 text-red-200";
    case "watch":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    default:
      return "border-sky-500/40 bg-sky-500/10 text-sky-200";
  }
}

function round(value: number | undefined): string {
  return value === undefined ? "—" : String(Math.round(value));
}

function loadProfile(): FarmerProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PROFILE;
}

export default function AgricultureDashboard() {
  const [profile, setProfile] = useState<FarmerProfile>(loadProfile);
  const [intel, setIntel] = useState<HarvestIntel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const persist = useCallback((next: FarmerProfile) => {
    setProfile(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const runIntel = useCallback(
    async (queryOverride?: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (queryOverride?.trim()) params.set("query", queryOverride.trim());
        if (profile.location.trim())
          params.set("location", profile.location.trim());
        if (profile.crop.trim()) params.set("crop", profile.crop.trim());
        if (profile.soilType.trim())
          params.set("soilType", profile.soilType.trim());
        const res = await fetch(`/api/agriculture/intel?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data.success)
          throw new Error(
            data.error || "Failed to load agriculture intelligence",
          );
        setIntel(data.intel);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load agriculture intelligence",
        );
      } finally {
        setLoading(false);
      }
    },
    [profile],
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="mb-6">
        <h1 className="text-4xl font-bold text-lime-400">
          🌾 Agriculture Intelligence
        </h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Decision support for Indian farmers. DBI clearly labels what is live
          data, what is a rule-based estimate, and what is a recommendation — it
          never presents estimates as verified facts.
        </p>
      </header>

      {/* Farmer profile */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-4 text-lg font-semibold text-slate-200">
          Farmer profile (optional — saved locally)
        </h2>
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Location (city/district)
            <input
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              value={profile.location}
              placeholder="e.g. Ludhiana"
              onChange={(e) =>
                persist({ ...profile, location: e.target.value })
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Crop
            <input
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              value={profile.crop}
              placeholder="e.g. wheat"
              onChange={(e) => persist({ ...profile, crop: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Soil type
            <input
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              value={profile.soilType}
              placeholder="e.g. alluvial"
              onChange={(e) =>
                persist({ ...profile, soilType: e.target.value })
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Season
            <select
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              value={profile.season}
              onChange={(e) => persist({ ...profile, season: e.target.value })}
            >
              <option value="kharif">Kharif</option>
              <option value="rabi">Rabi</option>
              <option value="zaid">Zaid</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Irrigation available
            <select
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              value={profile.irrigationAvailable ? "yes" : "no"}
              onChange={(e) =>
                persist({
                  ...profile,
                  irrigationAvailable: e.target.value === "yes",
                })
              }
            >
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
        </div>
        <button
          onClick={() => void runIntel()}
          disabled={loading}
          className="mt-4 rounded-lg bg-lime-600 px-5 py-2 font-medium hover:bg-lime-700 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Get agriculture recommendation"}
        </button>
      </section>

      {/* Quick prompts */}
      <section className="mt-4">
        <p className="mb-2 text-xs text-slate-500">
          Try an example question in the DBI chat, or here:
        </p>
        <div className="flex flex-wrap gap-2">
          {HINTS.map((hint) => (
            <button
              key={hint}
              onClick={() => void runIntel(hint)}
              className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-lime-500 hover:text-lime-300"
            >
              {hint}
            </button>
          ))}
        </div>
      </section>

      {error ? (
        <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {intel ? (
        <div className="mt-6 space-y-4">
          {/* Weather */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-sky-300">
              🌦 Weather {intel.weather.live ? "(live data)" : ""}
            </h2>
            {intel.weather.live ? (
              <div className="mt-3 grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Current
                  </p>
                  <p className="mt-1 text-xl font-semibold">
                    {round(intel.weather.current?.tempC)}°C{" "}
                    {intel.weather.current?.condition ?? ""}
                  </p>
                  {intel.weather.current?.humidityPct !== undefined ? (
                    <p className="text-sm text-slate-400">
                      Humidity {round(intel.weather.current.humidityPct)}%
                    </p>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">
                    Forecast
                  </p>
                  <ul className="mt-1 space-y-1 text-sm text-slate-300">
                    {(intel.weather.forecast ?? []).map((d) => (
                      <li key={d.date}>
                        {d.date}: {round(d.highC)}°C / {round(d.lowC)}°C · rain{" "}
                        {d.rainMm !== undefined ? `${d.rainMm} mm` : "—"}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-400">
                {intel.weather.unavailableReason ??
                  "Live weather data unavailable."}{" "}
                Add a location to try again.
              </p>
            )}
          </section>

          {/* Alerts */}
          {intel.alerts.length > 0 ? (
            <section className="space-y-2">
              {intel.alerts.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-2xl border px-4 py-3 ${severityStyle(a.severity)}`}
                >
                  <p className="font-medium">
                    [{a.severity}] {a.title}
                  </p>
                  <p className="text-sm opacity-90">{a.message}</p>
                  {a.recommendedAction ? (
                    <p className="mt-1 text-sm font-medium">
                      Action: {a.recommendedAction}
                    </p>
                  ) : null}
                </div>
              ))}
            </section>
          ) : null}

          {/* Irrigation */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-lime-300">
              💧 Irrigation recommendation
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Category: <span className="text-lime-400">RECOMMENDATION</span> ·
              weather basis: {intel.irrigation.basis.weather}
            </p>
            <p className="mt-2 text-sm text-slate-200">
              {intel.irrigation.message}
            </p>
            {intel.irrigation.rainMm !== null ? (
              <p className="mt-1 text-xs text-slate-500">
                Forecast rain: {intel.irrigation.rainMm} mm
              </p>
            ) : null}
            {intel.irrigation.caveats.length > 0 ? (
              <ul className="mt-2 list-disc pl-5 text-xs text-slate-500">
                {intel.irrigation.caveats.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            ) : null}
          </section>
          {/* Crop suitability */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-amber-300">
              🌱 Crop suitability
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Category:{" "}
              <span className="text-amber-400">RULE-BASED AI-REASONING</span>{" "}
              (reference knowledge, not measured)
            </p>
            <ul className="mt-3 space-y-2">
              {intel.cropRecommendations.map((c) => (
                <li
                  key={c.crop.name}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-white">
                      {c.crop.name}
                    </span>
                    <span className="text-sm font-semibold text-amber-300">
                      {c.score}/100
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{c.rationale}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Pests */}
          {intel.pests.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-rose-300">
                🐛 Pest & disease risk
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Category: <span className="text-rose-400">REFERENCE FACT</span>{" "}
                — verify with your local KVK/advisory
              </p>
              <ul className="mt-3 space-y-2">
                {intel.pests.map((p) => (
                  <li key={p.name} className="text-sm text-slate-300">
                    <span className="font-medium text-white">{p.name}</span>
                    <p className="text-slate-400">Symptoms: {p.symptoms}</p>
                    <p className="text-slate-500">Prevention: {p.prevention}</p>
                    <p className="text-slate-500">Treatment: {p.treatment}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Yield */}
          {intel.yieldEstimate ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-purple-300">
                📊 Yield estimate
              </h2>
              <p className="mt-1 text-xs text-purple-400">
                Category: RULE-BASED PREDICTION — NOT a validated model
              </p>
              <p className="mt-2 text-2xl font-bold text-white">
                ~{intel.yieldEstimate.estimateTPerHa} t/ha{" "}
                <span className="text-sm font-normal text-slate-500">
                  (reference {intel.yieldEstimate.referenceTPerHa} t/ha)
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {intel.yieldEstimate.disclaimer}
              </p>
            </section>
          ) : null}

          {/* Market */}
          {intel.market ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-emerald-300">
                📈 Market
              </h2>
              <p className="mt-1 text-xs text-emerald-400">
                FACT — live prices only from a configured reliable source
              </p>
              <p className="mt-2 text-sm text-slate-300">{intel.market.note}</p>
            </section>
          ) : null}

          {/* Schemes */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-indigo-300">
              🏛 Government schemes
            </h2>
            <p className="mt-1 text-xs text-indigo-400">
              FACT — always verify current eligibility on the official portal
            </p>
            <ul className="mt-3 space-y-2">
              {intel.schemes.map((s) => (
                <li
                  key={s.name}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-3"
                >
                  <p className="font-medium text-white">
                    {s.name}
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      {s.fullName}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-slate-300">{s.summary}</p>
                  {s.source?.name ? (
                    <p className="mt-1 text-xs text-slate-500">
                      Source: {s.source.name}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </div>
  );
}
