"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

type WorkflowSummary = {
  id: string;
  name: string;
  updatedAt?: string;
};

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/workflows");
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error ?? "Failed to load workflows");
        }
        const items: WorkflowSummary[] = (Array.isArray(json.items) ? json.items : []).map(
          (w: { id: string; name: string; updatedAt?: string }) => ({
            id: w.id,
            name: w.name,
            updatedAt: w.updatedAt,
          })
        );
        if (!cancelled) {
          setWorkflows(items);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load workflows");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-100">Workflows</h1>
          <p className="mt-1 text-sm text-slate-400">
            Visual AI workflow builder — design, run, and monitor automations.
          </p>
        </div>
        <Link
          href="/workflows/builder"
          className="flex items-center gap-2 rounded-lg border border-slate-700 bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          <Plus size={16} />
          New Workflow
        </Link>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
          Loading workflows…
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-6 text-sm text-red-200">
          {error}
        </div>
      )}

      {!loading && !error && workflows.length === 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
          No workflows yet. Create your first workflow to get started.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {workflows.map((wf) => (
          <Link
            key={wf.id}
            href={`/workflows/builder?id=${encodeURIComponent(wf.id)}`}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-blue-500 hover:bg-slate-800/80"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-100">{wf.name}</h2>
              {wf.updatedAt && (
                <span className="text-xs text-slate-500">
                  {new Date(wf.updatedAt).toLocaleString()}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-400">
              Open in visual builder to edit nodes, configure agents, and run.
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
