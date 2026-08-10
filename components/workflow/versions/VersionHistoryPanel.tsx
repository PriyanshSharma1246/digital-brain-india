"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, History, RotateCcw, Trash2 } from "lucide-react";
import type { WorkflowVersionRecord } from "@/lib/workflow/types";
import {
  formatVersionDate,
  summarizeDiff,
  toVersionListItem,
  versionLabel,
  versionSummary,
  type VersionListItem,
} from "./types";

type Props = {
  workflowId: string;
  /** The workflow's current saved version (matches the live editor state). */
  currentVersion: number;
  /** Called after a restore or snapshot so the parent can refresh the canvas. */
  onRefreshed: () => void;
};

type NoticeKind = "success" | "error";
type Notice = { kind: NoticeKind; text: string } | null;

type DiffResult = {
  addedNodes: number;
  removedNodes: number;
  modifiedNodes: number;
  addedEdges: number;
  removedEdges: number;
  modifiedEdges: number;
};

export default function VersionHistoryPanel({ workflowId, currentVersion, onRefreshed }: Props) {
  const [versions, setVersions] = useState<WorkflowVersionRecord[]>([]);
  const [items, setItems] = useState<VersionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [snapshotting, setSnapshotting] = useState(false);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const setNoticeSoon = useCallback((kind: NoticeKind, text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4500);
  }, []);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/versions`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to load versions");
      }
      const list: WorkflowVersionRecord[] = json.versions ?? [];
      setVersions(list);
      setItems(list.map((v) => toVersionListItem(v, currentVersion)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load versions");
    } finally {
      setLoading(false);
    }
  }, [workflowId, currentVersion]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await loadVersions();
      if (!cancelled) setSelectedId(null);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadVersions]);

  // Diff a selected version against the live (current) version.
  const loadDiff = useCallback(
    async (selected: VersionListItem) => {
      if (selected.version === currentVersion) {
        setDiff(null);
        return;
      }
      setDiffLoading(true);
      try {
        const res = await fetch(
          `/api/workflows/${workflowId}/versions/diff?from=${selected.version}&to=${currentVersion}`
        );
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error ?? "Failed to compute diff");
        }
        const d = json.diff ?? {};
        setDiff({
          addedNodes: d.addedNodes?.length ?? 0,
          removedNodes: d.removedNodes?.length ?? 0,
          modifiedNodes: d.modifiedNodes?.length ?? 0,
          addedEdges: d.addedEdges?.length ?? 0,
          removedEdges: d.removedEdges?.length ?? 0,
          modifiedEdges: d.modifiedEdges?.length ?? 0,
        });
      } catch {
        setDiff(null);
      } finally {
        setDiffLoading(false);
      }
    },
    [workflowId, currentVersion]
  );

  const handleSelect = useCallback(
    (item: VersionListItem) => {
      setSelectedId(item.id);
      void loadDiff(item);
    },
    [loadDiff]
  );

  const createSnapshot = useCallback(async () => {
    setSnapshotting(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Snapshot" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error ?? "Failed to create snapshot");
      }
      if (json.reason === "unchanged") {
        setNoticeSoon("success", "No changes to snapshot");
      } else {
        setNoticeSoon("success", `Snapshot created as ${versionLabel(json.version?.version ?? 0, currentVersion)}`);
        onRefreshed();
      }
      await loadVersions();
    } catch (err) {
      setNoticeSoon("error", err instanceof Error ? err.message : "Failed to create snapshot");
    } finally {
      setSnapshotting(false);
    }
  }, [workflowId, currentVersion, setNoticeSoon, onRefreshed, loadVersions]);

  const requestRestore = useCallback(
    (item: VersionListItem) => {
      if (
        !window.confirm(
          `Replace the live workflow with version ${item.version}?\nThis adds a new "Restored from v${item.version}" version to history.`
        )
      ) {
        return;
      }
      setRestoring(item.version);
      setNotice(null);
      fetch(`/api/workflows/${workflowId}/versions/${item.version}/restore`, { method: "POST" })
        .then(async (res) => {
          const json = await res.json();
          if (!res.ok || !json.success) {
            throw new Error(json.error ?? "Failed to restore version");
          }
          setNoticeSoon("success", `Restored from v${item.version}`);
          onRefreshed();
          return loadVersions();
        })
        .catch((err) => setNoticeSoon("error", err instanceof Error ? err.message : "Failed to restore"))
        .finally(() => setRestoring(null));
    },
    [workflowId, setNoticeSoon, onRefreshed, loadVersions]
  );

  return (
    <aside className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-slate-800 bg-slate-900/80">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <History size={16} className="text-slate-400" />
          <h2 className="text-sm font-semibold text-slate-200">Version History</h2>
        </div>
        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300">
          {versionLabel(currentVersion, currentVersion)}
        </span>
      </div>

      <div className="flex items-center gap-2 p-3">
        <button
          type="button"
          onClick={createSnapshot}
          disabled={snapshotting}
          className="flex-1 rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-60"
        >
          {snapshotting ? (
            <span className="flex items-center justify-center gap-1">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
              Snapshot…
            </span>
          ) : (
            "Snapshot"
          )}
        </button>
      </div>

      {notice && (
        <div
          className={`mx-3 mb-2 rounded-md px-3 py-1.5 text-xs ${
            notice.kind === "success"
              ? "border border-green-900/40 bg-green-950/40 text-green-200"
              : "border border-red-900/40 bg-red-950/40 text-red-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading && <div className="p-4 text-center text-sm text-slate-500">Loading versions…</div>}
      {error && <div className="p-3 text-center text-sm text-red-300">{error}</div>}

      {!loading && !error && items.length === 0 && (
        <div className="p-4 text-center text-sm text-slate-500">No saved versions yet.</div>
      )}

      <ul className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
        {items.map((item) => {
          const selected = selectedId === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleSelect(item)}
                className={`block w-full px-4 py-2.5 text-left transition ${
                  item.version === currentVersion
                    ? "bg-slate-800/60"
                    : selected
                      ? "bg-slate-800/40"
                      : "hover:bg-slate-800/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">
                    {versionLabel(item.version, currentVersion)}
                  </span>
                  <span className="text-xs text-slate-500">{formatVersionDate(item.createdAt)}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {versionSummary(item)}
                </p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500/80">
                  <span>{item.nodeCount} nodes</span>
                  <span>{item.edgeCount} edges</span>
                </div>
              </button>

              {item.version !== currentVersion && (
                <div className="flex items-center justify-end gap-1 border-t border-slate-800/60 px-4 py-1.5">
                  {diffLoading && selected && (
                    <span className="text-xs text-slate-500">diff…</span>
                  )}
                  {!diffLoading && selected && diff && (
                    <span className="text-xs text-slate-400" title={`Diff vs v${currentVersion}`}>
                      {summarizeDiff(diff)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => requestRestore(item)}
                    disabled={restoring === item.version}
                    className="flex items-center justify-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-200 opacity-70 transition hover:opacity-100 hover:bg-slate-800 disabled:opacity-60"
                    title={`Restore from v${item.version}`}
                  >
                    {restoring === item.version ? (
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : (
                      <RotateCcw size={12} />
                    )}
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void createSnapshot();
                    }}
                    className="flex items-center justify-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-200 opacity-70 transition hover:opacity-100 hover:bg-slate-800"
                    title="Snapshot the live editor state as a new version"
                  >
                    <Clock size={12} />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="border-t border-slate-800 px-3 py-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5 rounded-md px-2 py-1 text-red-300/60 opacity-60">
          <Trash2 size={12} />
          Prune history <span className="opacity-50">(soon)</span>
        </span>
      </div>
    </aside>
  );
}
