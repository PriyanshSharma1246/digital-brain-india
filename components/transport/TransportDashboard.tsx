"use client";

import { useCallback, useState } from "react";

/**
 * Transport Intelligence Dashboard.
 *
 * Calls the Transport Intelligence API and clearly labels each section's trust
 * category. Live traffic data is HONESTLY reported as unavailable when no live
 * API is configured — DBI never invents traffic data.
 */

interface TransportIntel {
  resolved: { intent: string; location?: string | null };
  modes: Array<{
    name: string;
    description: string;
    availability: string;
    costHint: string;
  }>;
  publicTransport: Array<{ name: string; description: string; coverage: string; note: string }>;
  roadSafety: Array<{ topic: string; summary: string }>;
  traffic: { live: boolean; location: string; message: string };
}

const HINTS = [
  "What are my transport options between Mumbai and Pune?",
  "Tell me about the Delhi Metro.",
  "Best transport option?",
  "Road safety tips for two-wheelers.",
  "Is there heavy traffic right now in Bengaluru?",
];

export default function TransportDashboard() {
  const [query, setQuery] = useState("");
  const [intel, setIntel] = useState<TransportIntel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runIntel = useCallback(async (queryOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      const final = (queryOverride ?? query).trim();
      const params = new URLSearchParams();
      if (final) params.set("query", final);
      const res = await fetch(`/api/transport/intel?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.error || "Failed to load transport intelligence");
      setIntel(data.intel);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load transport intelligence",
      );
    } finally {
      setLoading(false);
    }
  }, [query]);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="mb-6">
        <h1 className="text-4xl font-bold text-amber-400">
          🚦 Transport Intelligence
        </h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Transport modes, route guidance, public transport, and road safety
          for India. DBI clearly labels reference knowledge vs. live data, and
          it never invents live traffic conditions.
        </p>
      </header>

      {/* Query input */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="mb-3 text-lg font-semibold text-slate-200">
          Ask a transport question
        </h2>
        <div className="flex gap-3">
          <input
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            value={query}
            placeholder="e.g. What are my transport options?"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void runIntel();
            }}
          />
          <button
            onClick={() => void runIntel()}
            disabled={loading}
            className="rounded-lg bg-amber-600 px-5 py-2 font-medium hover:bg-amber-700 disabled:opacity-50"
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
              className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-amber-500 hover:text-amber-300"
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
            <p className="mt-1 text-xs text-slate-400">
              Intent: {intel.resolved.intent} · Location:{" "}
              {intel.resolved.location ?? "not specified"}
            </p>
          </section>

          {/* Traffic — honest availability */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-lg font-semibold text-red-300">🚧 Live traffic</h2>
            <p className="mt-1 text-xs text-red-400">
              Category:{" "}
              <span className="font-semibold">
                {intel.traffic.live ? "LIVE DATA" : "UNAVAILABLE"}
              </span>
            </p>
            <p className="mt-2 text-sm text-slate-300">{intel.traffic.message}</p>
          </section>

          {/* Modes */}
          {intel.modes.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-amber-300">🚌 Transport modes</h2>
              <p className="mt-1 text-xs text-amber-400">
                Category:{" "}
                <span className="font-semibold">REFERENCE</span> — availability
                varies by location
              </p>
              <ul className="mt-3 space-y-3">
                {intel.modes.map((m) => (
                  <li key={m.name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{m.name}</p>
                    <p className="mt-1 text-sm text-slate-300">{m.description}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Availability: {m.availability} · Cost: {m.costHint}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
{/* Public transport */}
          {intel.publicTransport.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-sky-300">🚇 Public transport</h2>
              <p className="mt-1 text-xs text-sky-400">
                Category: <span className="font-semibold">REFERENCE</span> —
                check official schedules
              </p>
              <ul className="mt-3 space-y-2">
                {intel.publicTransport.map((p) => (
                  <li key={p.name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{p.name}</p>
                    <p className="mt-1 text-sm text-slate-300">
                      {p.description} ({p.coverage})
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Note: {p.note}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Road safety */}
          {intel.roadSafety.length > 0 ? (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="text-lg font-semibold text-emerald-300">🛡 Road safety</h2>
              <p className="mt-1 text-xs text-emerald-400">
                Category: <span className="font-semibold">FACT</span> — Motor
                Vehicles Act guidance
              </p>
              <ul className="mt-3 space-y-2">
                {intel.roadSafety.map((r) => (
                  <li key={r.topic} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <p className="font-medium text-white">{r.topic}</p>
                    <p className="mt-1 text-sm text-slate-300">{r.summary}</p>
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