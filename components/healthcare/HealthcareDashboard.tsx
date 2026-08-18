"use client";

import { useCallback, useState } from "react";

/**
 * Healthcare Intelligence Dashboard.
 *
 * Extends the existing DBI dashboard with a public-health decision-support
 * view. Calls the Healthcare Intelligence API and clearly labels each section's
 * trust category (FACT / LIVE DATA / RECOMMENDATION / REFERENCE). It never
 * fabricates medical facts — disease info is general public-health reference
 * knowledge, and nearby-healthcare live data is honestly marked unavailable
 * when no live facility API is configured.
 */

interface HarvestIntel {
  resolved: {
    location?: string | null;
    intent: string;
  };
  diseases: Array<{
    name: string;
    description: string;
    prevention: string;
    whenToSeekCare: string;
    severity: string;
  }>;
  publicHealth: Array<{
    topic: string;
    summary: string;
    source: string;
  }>;
  schemes: Array<{
    name: string;
    summary: string;
    eligibility: string;
    source: string;
  }>;
  emergencyGuidance?: string;
  nearby: {
    available: boolean;
    location: string;
    message: string;
  };
}

const HINTS = [
  "Tell me about dengue.",
  "What health schemes are available to me?",
  "Where can I get urgent care in Delhi?",
  "What vaccinations should children get?",
  "What are the symptoms of malaria?",
];

function severityStyle(severity: string): string {
  switch (severity) {
    case "high":
      return "border-red-500/40 bg-red-500/10 text-red-200";
    case "medium":
      return "border-amber-500/40 bg-amber-500/10 text-amber-200";
    default:
      return "border-sky-500/40 bg-sky-500/10 text-sky-200";
  }
}

export default function HealthcareDashboard() {
  const [query, setQuery] = useState("");
  const [intel, setIntel] = useState<HarvestIntel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runIntel = useCallback(async (queryOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      const final = (queryOverride ?? query).trim();
      const params = new URLSearchParams();
      if (final) params.set("query", final);
      const res = await fetch(`/api/health/intel?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.error || "Failed to load healthcare intelligence");
      setIntel(data.intel);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load healthcare intelligence",
      );
    } finally {
      setLoading(false);
    }
  }, [query]);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="mb-6">
        <h1 className="text-4xl font-bold text-green-400">
          🏥 Healthcare Intelligence
        </h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Public-health information and guidance for India. DBI clearly labels
          what is reference knowledge (FACT), what is AI recommendation, and
          what live data is unavailable. It never fabricates medical facts — for
          a diagnosis or emergency, please consult a qualified medical
          professional.
        </p>
      </header>

      {/* Query input */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-3 text-lg font-semibold text-slate-200">
          Ask a health question
        </h2>
        <div className="flex gap-3">
          <input
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            value={query}
            placeholder="e.g. Tell me about dengue"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void runIntel();
            }}
          />
          <button
            onClick={() => void runIntel()}
            disabled={loading}
            className="rounded-lg bg-green-600 px-5 py-2 font-medium hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? "Loading…" : "Get guidance"}
          </button>
        </div>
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
              onClick={() => {
                setQuery(hint);
                void runIntel(hint);
              }}
              className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-green-500 hover:text-green-300"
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
          {/* Resolved context */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-slate-200">
              🧭 Resolved context
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Location: {intel.resolved.location ?? "not specified"} · Intent:{" "}
              {intel.resolved.intent}
            </p>
          </section>

          {/* Emergency guidance */}
          {intel.emergencyGuidance ? (
            <section className="rounded-2xl border border-red-500/50 bg-red-500/10 p-5">
              <h2 className="text-lg font-semibold text-red-200">
                🚨 Emergency guidance
              </h2>
              <p className="mt-1 text-xs text-red-300">
                Category: <span className="font-semibold">RECOMMENDATION</span>{" "}
                — call 112/108 for urgent care
              </p>
              <p className="mt-2 text-sm text-red-100">
                {intel.emergencyGuidance}
              </p>
            </section>
          ) : null}

          {/* Diseases */}
          {intel.diseases.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-rose-300">
                🦠 Disease information
              </h2>
              <p className="mt-1 text-xs text-rose-400">
                Category: <span className="font-semibold">REFERENCE FACT</span>{" "}
                — verify with a doctor
              </p>
              <ul className="mt-3 space-y-3">
                {intel.diseases.map((d) => (
                  <li
                    key={d.name}
                    className={`rounded-lg border px-4 py-3 ${severityStyle(d.severity)}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white">{d.name}</span>
                      <span className="text-xs uppercase tracking-wide">
                        severity: {d.severity}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-300">
                      {d.description}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      <span className="font-medium">Prevention:</span>{" "}
                      {d.prevention}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      <span className="font-medium">When to seek care:</span>{" "}
                      {d.whenToSeekCare}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}


          {/* Public health */}
          {intel.publicHealth.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-sky-300">
                🌱 Public health guidance
              </h2>
              <p className="mt-1 text-xs text-sky-400">
                Category: <span className="font-semibold">FACT</span> (general)
              </p>
              <ul className="mt-3 space-y-2">
                {intel.publicHealth.map((p) => (
                  <li key={p.topic} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{p.topic}</p>
                    <p className="mt-1 text-sm text-slate-300">{p.summary}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Source: {p.source}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Nearby healthcare */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-indigo-300">
              📍 Nearby healthcare
            </h2>
            <p className="mt-1 text-xs text-indigo-400">
              Category:{" "}
              <span className="font-semibold">
                {intel.nearby.available ? "LIVE DATA" : "UNAVAILABLE"}
              </span>
            </p>
            <p className="mt-2 text-sm text-slate-300">{intel.nearby.message}</p>
          </section>

          {/* Schemes */}
          {intel.schemes.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-teal-300">
                🏛 Government health schemes
              </h2>
              <p className="mt-1 text-xs text-teal-400">
                Category: <span className="font-semibold">FACT</span> — always
                verify current eligibility on the official portal
              </p>
              <ul className="mt-3 space-y-2">
                {intel.schemes.map((s) => (
                  <li
                    key={s.name}
                    className="rounded-lg border border-slate-800 bg-slate-950 p-3"
                  >
                    <p className="font-medium text-white">{s.name}</p>
                    <p className="mt-1 text-sm text-slate-300">{s.summary}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Eligibility: {s.eligibility}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Source: {s.source}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

