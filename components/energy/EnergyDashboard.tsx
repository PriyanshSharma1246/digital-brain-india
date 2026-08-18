"use client";

import { useCallback, useState } from "react";

/**
 * Energy Intelligence Dashboard.
 *
 * Calls the Energy Intelligence API and clearly labels each section's trust
 * category. Live grid/tariff data is never fabricated.
 */

interface EnergyIntel {
  resolved: { intent: string };
  electricity: Array<{ topic: string; summary: string }>;
  renewables: Array<{
    name: string;
    description: string;
    suitability: string;
    considerations: string;
  }>;
  savings: Array<{ title: string; detail: string }>;
  evs: Array<{ topic: string; summary: string }>;
  schemes: Array<{
    name: string;
    summary: string;
    eligibility: string;
    source: string;
  }>;
}

const HINTS = [
  "What renewable energy suits my village?",
  "How can I reduce my electricity bill?",
  "Tell me about rooftop solar schemes.",
  "Should I buy an electric vehicle?",
  "How does my electricity tariff work?",
];

export default function EnergyDashboard() {
  const [query, setQuery] = useState("");
  const [intel, setIntel] = useState<EnergyIntel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runIntel = useCallback(async (queryOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      const final = (queryOverride ?? query).trim();
      const params = new URLSearchParams();
      if (final) params.set("query", final);
      const res = await fetch(`/api/energy/intel?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.error || "Failed to load energy intelligence");
      setIntel(data.intel);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load energy intelligence",
      );
    } finally {
      setLoading(false);
    }
  }, [query]);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="mb-6">
        <h1 className="text-4xl font-bold text-yellow-400">
          ⚡ Energy Intelligence
        </h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Electricity information, renewable energy options, energy-saving
          tips, EV guidance, and government energy schemes. DBI clearly labels
          reference knowledge vs. recommendations and never fabricates live
          grid/tariff data.
        </p>
      </header>

      {/* Query input */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-3 text-lg font-semibold text-slate-200">
          Ask an energy question
        </h2>
        <div className="flex gap-3">
          <input
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            value={query}
            placeholder="e.g. What renewable energy suits my village?"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void runIntel();
            }}
          />
          <button
            onClick={() => void runIntel()}
            disabled={loading}
            className="rounded-lg bg-yellow-600 px-5 py-2 font-medium hover:bg-yellow-700 disabled:opacity-50"
          >
            {loading ? "Loading…" : "Get info"}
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
              className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-yellow-500 hover:text-yellow-300"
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
            <h2 className="text-lg font-semibold text-slate-200">🧭 Resolved context</h2>
            <p className="mt-1 text-xs text-slate-400">Intent: {intel.resolved.intent}</p>
          </section>

          {/* Electricity */}
          {intel.electricity.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-sky-300">🔌 Electricity information</h2>
              <p className="mt-1 text-xs text-sky-400">
                Category: <span className="font-semibold">REFERENCE</span> —
                check your DISCOM for live tariff
              </p>
              <ul className="mt-3 space-y-2">
                {intel.electricity.map((e) => (
                  <li key={e.topic} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{e.topic}</p>
                    <p className="mt-1 text-sm text-slate-300">{e.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Renewables */}
          {intel.renewables.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-amber-300">☀️ Renewable energy options</h2>
              <p className="mt-1 text-xs text-amber-400">
                Category: <span className="font-semibold">REFERENCE</span> —
                assess site suitability
              </p>
              <ul className="mt-3 space-y-3">
                {intel.renewables.map((r) => (
                  <li key={r.name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{r.name}</p>
                    <p className="mt-1 text-sm text-slate-300">{r.description}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Suitability: {r.suitability}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Considerations: {r.considerations}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
{/* Savings */}
          {intel.savings.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-emerald-300">💡 Energy-saving recommendations</h2>
              <p className="mt-1 text-xs text-emerald-400">Category: RECOMMENDATION</p>
              <ul className="mt-3 space-y-2">
                {intel.savings.map((s) => (
                  <li key={s.title} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{s.title}</p>
                    <p className="mt-1 text-sm text-slate-300">{s.detail}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* EVs */}
          {intel.evs.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-teal-300">🚗 Electric vehicles</h2>
              <p className="mt-1 text-xs text-teal-400">
                Category: <span className="font-semibold">REFERENCE</span>
              </p>
              <ul className="mt-3 space-y-2">
                {intel.evs.map((e) => (
                  <li key={e.topic} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{e.topic}</p>
                    <p className="mt-1 text-sm text-slate-300">{e.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Schemes */}
          {intel.schemes.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-indigo-300">🏛 Government energy schemes</h2>
              <p className="mt-1 text-xs text-indigo-400">
                Category: <span className="font-semibold">FACT</span> — verify
                eligibility on official portal
              </p>
              <ul className="mt-3 space-y-2">
                {intel.schemes.map((s) => (
                  <li key={s.name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{s.name}</p>
                    <p className="mt-1 text-sm text-slate-300">{s.summary}</p>
                    <p className="mt-1 text-xs text-slate-400">Eligibility: {s.eligibility}</p>
                    <p className="mt-1 text-xs text-slate-500">Source: {s.source}</p>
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