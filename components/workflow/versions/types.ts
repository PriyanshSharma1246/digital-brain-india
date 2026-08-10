"use client";

/**
 * Phase 13.1 — Workflow Versioning (UI layer).
 *
 * Pure data-mapping helpers consumed by the VersionHistoryPanel and wired into
 * the runs dashboard. Kept free of any rendering so they can be unit-tested in
 * isolation (mirrors the approach in components/workflow/__tests__/types.test.ts).
 */

import type { WorkflowVersionRecord } from "@/lib/workflow/types";

/** A single, minimal version row for display in the history panel. */
export interface VersionListItem {
  id: string;
  /** 1-based version number. */
  version: number;
  name: string;
  message: string | null;
  createdAt: string;
  nodeCount: number;
  edgeCount: number;
}

/** Maps a persisted WorkflowVersionRecord into the list-item shape. */
export function toVersionListItem(record: WorkflowVersionRecord, currentVersion: number): VersionListItem {
  const nodes = record.definition?.nodes ?? [];
  const edges = record.definition?.edges ?? [];
  return {
    id: record.id,
    version: record.version,
    name: record.name,
    message: record.message ?? null,
    createdAt: record.createdAt,
    nodeCount: Array.isArray(nodes) ? nodes.length : 0,
    edgeCount: Array.isArray(edges) ? edges.length : 0,
  };
}

/** "vX (current)" / "vX" / "vX (live)" label. */
export function versionLabel(version: number, currentVersion?: number): string {
  const label = `v${version}`;
  if (currentVersion === undefined || version === currentVersion) return `${label} (current)`;
  return label;
}

/** Human-friendly date for a version snapshot. */
export function formatVersionDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const diffMs = now.getTime() - date.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  if (diffHours < 24) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Short summary of a version message for the list row. */
export function versionSummary(record: VersionListItem): string {
  if (record.message) return record.message;
  return record.version === 1 ? "Initial version" : "Updated workflow";
}

/**
 * Builds a concise diff summary string from node/edge counts, e.g.
 * "+2 nodes, -1 node, 3 edits".
 */
export function summarizeDiff(counts: {
  addedNodes: number;
  removedNodes: number;
  modifiedNodes: number;
  addedEdges: number;
  removedEdges: number;
  modifiedEdges: number;
}): string {
  const parts: string[] = [];
  const nodeEdits = counts.modifiedNodes + counts.modifiedEdges;
  if (counts.addedNodes > 0) parts.push(`+${counts.addedNodes} nodes added`);
  if (counts.removedNodes > 0) parts.push(`-${counts.removedNodes} nodes removed`);
  if (nodeEdits > 0) parts.push(`${nodeEdits} edit${nodeEdits === 1 ? "" : "s"}`);
  if (counts.addedEdges > 0) parts.push(`+${counts.addedEdges} edges`);
  if (counts.removedEdges > 0) parts.push(`-${counts.removedEdges} edges`);
  if (parts.length === 0) return "No changes";
  return parts.join(", ");
}
