/**
 * Phase 13.1 — Workflow Versioning.
 *
 * Workflows keep an append-only history of immutable snapshots. Each save
 * (and restore) produces a new WorkflowVersion row whose `definition` column
 * holds `{ nodes, edges }` in the exact backend shape the engine consumes.
 * `Workflow.version` always points at the snapshot matching the live
 * definition, so:
 *   - runs can be pinned to a specific version (run reproducibility),
 *   - past versions can be compared (diff) and restored.
 *
 * Pure transform / diff helpers live at the top and are unit-tested without a
 * database; the `prisma.*` functions are thin transactional wrappers.
 */
import { prisma } from "@/lib/prisma";
import { logError, logEvent } from "@/lib/logger";
import type {
  VersionDefinitionSnapshot,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowVersionDiff,
  WorkflowVersionRecord,
} from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Structural shape of a workflow row returned by Prisma (with graph). */
type WorkflowWithGraph = {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  status: string;
  version: number;
  nodes: {
    id: string;
    name: string | null;
    type: string;
    positionX: number;
    positionY: number;
    configuration: unknown;
  }[];
  edges: {
    id: string;
    sourceNode: string;
    targetNode: string;
    condition: string | null;
  }[];
};

/** Strips transient row metadata (workflowId) from a node before snapshotting. */
function stripNodeRow(row: Record<string, unknown>): WorkflowNode {
  const { workflowId: _workflowId, workflow: _workflow, ...rest } = row;
  return rest as unknown as WorkflowNode;
}

/** Strips transient row metadata (workflowId) from an edge before snapshotting. */
function stripEdgeRow(row: Record<string, unknown>): WorkflowEdge {
  const { workflowId: _workflowId, workflow: _workflow, ...rest } = row;
  return rest as unknown as WorkflowEdge;
}

/**
 * Maps a Prisma workflow row (incl. nodes + edges) into the engine-facing
 * WorkflowDefinition shape.
 */
export function workflowRowToDefinition(wf: WorkflowWithGraph): WorkflowDefinition {
  return {
    id: wf.id,
    name: wf.name,
    description: wf.description ?? undefined,
    ownerId: wf.ownerId,
    status: wf.status,
    version: wf.version,
    nodes: wf.nodes.map((n) => ({
      id: n.id,
      workflowId: wf.id,
      name: n.name ?? null,
      type: n.type,
      positionX: n.positionX ?? 0,
      positionY: n.positionY ?? 0,
      configuration: (n.configuration as Record<string, unknown> | null) ?? null,
    })),
    edges: wf.edges.map((e) => ({
      id: e.id,
      workflowId: wf.id,
      sourceNode: e.sourceNode,
      targetNode: e.targetNode,
      condition: e.condition ?? null,
    })),
  };
}

/** Extracts the immutable `{ nodes, edges }` snapshot from a definition. */
export function snapshotDefinition(def: WorkflowDefinition): VersionDefinitionSnapshot {
  return {
    nodes: def.nodes.map((n) =>
      stripNodeRow({ ...n } as unknown as Record<string, unknown>)
    ),
    edges: def.edges.map((e) =>
      stripEdgeRow({ ...e } as unknown as Record<string, unknown>)
    ),
  };
}

/**
 * Rebuilds a full engine-facing WorkflowDefinition from a version snapshot,
 * attaching workflow-level metadata.
 */
export function buildWorkflowDefinition(
  meta: {
    id: string;
    name: string;
    description?: string | null;
    ownerId: string;
    status?: string | null;
    version?: number;
  },
  snapshot: VersionDefinitionSnapshot
): WorkflowDefinition {
  return {
    id: meta.id,
    name: meta.name,
    description: meta.description ?? undefined,
    ownerId: meta.ownerId,
    status: meta.status ?? "draft",
    version: meta.version ?? 1,
    nodes: snapshot.nodes.map((n) => ({ ...n, workflowId: meta.id })),
    edges: snapshot.edges.map((e) => ({ ...e, workflowId: meta.id })),
  };
}

/** The next version number given existing ones (1 when the list is empty). */
export function computeNextVersion(existing: number[]): number {
  if (existing.length === 0) return 1;
  return Math.max(...existing) + 1;
}

/** Stable, order-independent serialization of a node / edge set. */
function stableSerialize(
  rows: unknown[],
  key: (row: Record<string, unknown>) => string
): string {
  return JSON.stringify(
    [...rows]
      .map((r) => r as Record<string, unknown>)
      .sort((a, b) => key(a).localeCompare(key(b)))
  );
}

/**
 * Compares two version snapshots structurally (nodes/edges only). Entry order
 * is irrelevant — only ids and content matter.
 */
export function isSnapshotEqual(
  a: VersionDefinitionSnapshot,
  b: VersionDefinitionSnapshot
): boolean {
  const nodeKey = (r: Record<string, unknown>) => String(r.id ?? "");
  const edgeKey = (r: Record<string, unknown>) => String(r.id ?? "");
  return (
    stableSerialize(a.nodes, nodeKey) === stableSerialize(b.nodes, nodeKey) &&
    stableSerialize(a.edges, edgeKey) === stableSerialize(b.edges, edgeKey)
  );
}
/** Deep-compares a single value, normalizing undefined/null to reduce noise. */
function sameValue(a: unknown, b: unknown, key: string): boolean {
  const norm = (v: unknown): unknown => {
    if (v === undefined || v === null) return null;
    if (key === "configuration" && typeof v === "object") {
      return JSON.parse(JSON.stringify(v));
    }
    return v;
  };
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

const NODE_FIELDS = ["name", "type", "positionX", "positionY", "configuration"] as const;
const EDGE_FIELDS = ["sourceNode", "targetNode", "condition"] as const;

function changedKeys(
  from: Record<string, unknown>,
  to: Record<string, unknown>,
  fields: readonly string[]
): string[] {
  return fields.filter((f) => !sameValue(from[f], to[f], f));
}

/**
 * Diffs two workflow definitions (from version N → M). Pure — no I/O.
 *
 * Returns added / removed / modified nodes and edges. A node is "modified"
 * when any of name / type / positionX / positionY / configuration changed; an
 * edge when sourceNode / targetNode / condition changed.
 */
export function diffWorkflowDefinitions(
  from: WorkflowDefinition,
  to: WorkflowDefinition
): WorkflowVersionDiff {
  const fromNodes = new Map(from.nodes.map((n) => [n.id, n]));
  const toNodes = new Map(to.nodes.map((n) => [n.id, n]));
  const fromEdges = new Map(from.edges.map((e) => [e.id, e]));
  const toEdges = new Map(to.edges.map((e) => [e.id, e]));

  const addedNodes = to.nodes
    .filter((n) => !fromNodes.has(n.id))
    .map((n) => ({ id: n.id, name: n.name ?? null, type: n.type, kind: "added" as const }));
  const removedNodes = from.nodes
    .filter((n) => !toNodes.has(n.id))
    .map((n) => ({ id: n.id, name: n.name ?? null, type: n.type, kind: "removed" as const }));
  const modifiedNodes = to.nodes
    .filter((n) => fromNodes.has(n.id))
    .flatMap((n) => {
      const fromN = fromNodes.get(n.id) as unknown as Record<string, unknown>;
      const toN = { ...(n as unknown as Record<string, unknown>) };
      const changed = changedKeys(fromN, toN, NODE_FIELDS as readonly string[]);
      if (changed.length === 0) return [];
      return [{ id: n.id, name: n.name ?? null, type: n.type, kind: "modified" as const, changed }];
    });

  const addedEdges = to.edges
    .filter((e) => !fromEdges.has(e.id))
    .map((e) => ({
      id: e.id,
      sourceNode: e.sourceNode,
      targetNode: e.targetNode,
      kind: "added" as const,
    }));
  const removedEdges = from.edges
    .filter((e) => !toEdges.has(e.id))
    .map((e) => ({
      id: e.id,
      sourceNode: e.sourceNode,
      targetNode: e.targetNode,
      kind: "removed" as const,
    }));
  const modifiedEdges = to.edges
    .filter((e) => fromEdges.has(e.id))
    .flatMap((e) => {
      const fromE = fromEdges.get(e.id) as unknown as Record<string, unknown>;
      const toE = { ...(e as unknown as Record<string, unknown>) };
      const changed = changedKeys(fromE, toE, EDGE_FIELDS as readonly string[]);
      if (changed.length === 0) return [];
      return [
        {
          id: e.id,
          sourceNode: e.sourceNode,
          targetNode: e.targetNode,
          kind: "modified" as const,
          changed,
        },
      ];
    });

  const isEmpty =
    addedNodes.length === 0 &&
    removedNodes.length === 0 &&
    modifiedNodes.length === 0 &&
    addedEdges.length === 0 &&
    removedEdges.length === 0 &&
    modifiedEdges.length === 0;

  return {
    nodeCount: { from: from.nodes.length, to: to.nodes.length },
    edgeCount: { from: from.edges.length, to: to.edges.length },
    addedNodes,
    removedNodes,
    modifiedNodes,
    addedEdges,
    removedEdges,
    modifiedEdges,
    isEmpty,
  };
}
/** Maps a Prisma snapshot row into the public WorkflowVersionRecord shape. */
function toVersionRecord(row: {
  id: string;
  workflowId: string;
  version: number;
  name: string;
  description: string | null;
  message: string | null;
  definition: unknown;
  createdById: string | null;
  createdAt: Date | string;
}): WorkflowVersionRecord {
  const def = (row.definition ?? { nodes: [], edges: [] }) as VersionDefinitionSnapshot;
  return {
    id: row.id,
    workflowId: row.workflowId,
    version: row.version,
    name: row.name,
    description: row.description,
    message: row.message,
    definition: {
      nodes: Array.isArray(def.nodes) ? def.nodes : [],
      edges: Array.isArray(def.edges) ? def.edges : [],
    },
    createdById: row.createdById,
    createdAt:
      typeof row.createdAt === "string" ? row.createdAt : (row.createdAt as Date).toISOString(),
  };
}

export type CreateVersionOptions = {
  name: string;
  description?: string | null;
  /** Short human note shown in history (defaults to "Saved version"). */
  message?: string | null;
  definition: VersionDefinitionSnapshot;
  createdById?: string | null;
};

/**
 * Creates an immutable snapshot of a workflow definition and bumps
 * `Workflow.version` atomically. The snapshot becomes the new current version.
 * Returns the created WorkflowVersion record.
 */
export async function createWorkflowVersion(
  workflowId: string,
  opts: CreateVersionOptions
): Promise<WorkflowVersionRecord> {
  const { name, description, message, definition, createdById } = opts;
  let created: WorkflowVersionRecord;
  try {
    const row = await prisma.$transaction(async (tx) => {
      const latest = await tx.workflowVersion.count({ where: { workflowId } });
      const version = computeNextVersion(Array.from({ length: latest }, (_, i) => i + 1));
      const snapshot = JSON.parse(JSON.stringify(definition)) as VersionDefinitionSnapshot;
      const createdRow = await tx.workflowVersion.create({
        data: {
          workflowId,
          version,
          name,
          description: description ?? null,
          message: message ?? "Saved version",
          definition: snapshot as any,
          createdById: createdById ?? null,
        },
      });
      await tx.workflow.update({ where: { id: workflowId }, data: { version } });
      return createdRow;
    });
    created = toVersionRecord(row);
  } catch (err) {
    logError("Failed to create workflow version", {
      workflowId,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
  logEvent("info", "Workflow version created", { workflowId, version: created.version });
  return created;
}

/**
 * Creates a snapshot only when the definition actually differs from the
 * workflow's current version. Used by save endpoints so unmodified saves do
 * not spam history. Returns { created, reason }.
 */
export async function createWorkflowVersionIfChanged(
  workflowId: string,
  opts: CreateVersionOptions
): Promise<{ created: WorkflowVersionRecord | null; reason: "created" | "unchanged" | "not-found" }> {
  const workflow = await prisma.workflow.findUnique({ where: { id: workflowId } });
  if (!workflow) return { created: null, reason: "not-found" };

  const current = await prisma.workflowVersion.findFirst({
    where: { workflowId },
    orderBy: { version: "desc" },
  });
  if (current) {
    const record = toVersionRecord(current);
    const sameDefinition = isSnapshotEqual(record.definition, opts.definition);
    const sameName = record.name === opts.name;
    const sameDescription = (record.description ?? null) === (opts.description ?? null);
    if (sameDefinition && sameName && sameDescription) {
      return { created: null, reason: "unchanged" };
    }
  }

  const created = await createWorkflowVersion(workflowId, opts);
  return { created, reason: "created" };
}
/** Lists a workflow's snapshots, newest first. */
export async function listWorkflowVersions(workflowId: string): Promise<WorkflowVersionRecord[]> {
  const rows = await prisma.workflowVersion.findMany({
    where: { workflowId },
    orderBy: { version: "desc" },
  });
  return rows.map(toVersionRecord);
}

/** Returns a single snapshot by (workflow, version), or null. */
export async function getWorkflowVersion(
  workflowId: string,
  version: number
): Promise<WorkflowVersionRecord | null> {
  const row = await prisma.workflowVersion.findUnique({
    where: { workflowId_version: { workflowId, version } },
  });
  return row ? toVersionRecord(row) : null;
}

/**
 * Loads a saved snapshot as a full engine-facing WorkflowDefinition so a run
 * can be pinned to a specific version. Returns null when the workflow or the
 * version does not exist.
 */
export async function loadWorkflowVersionDefinition(
  workflowId: string,
  version: number
): Promise<WorkflowDefinition | null> {
  const workflow = await prisma.workflow.findUnique({ where: { id: workflowId } });
  if (!workflow) return null;
  const snapshot = await getWorkflowVersion(workflowId, version);
  if (!snapshot) return null;
  return buildWorkflowDefinition(
    {
      id: workflow.id,
      name: snapshot.name,
      description: snapshot.description,
      ownerId: workflow.ownerId,
      status: workflow.status,
      version: snapshot.version,
    },
    snapshot.definition
  );
}

/**
 * Restores a saved snapshot into the live workflow: nodes/edges are replaced
 * with the snapshot content and a NEW version of record is created from the
 * restored state ("Restored from vN"). History stays append-only.
 */
export async function restoreWorkflowVersion(
  workflowId: string,
  version: number,
  createdById?: string | null
): Promise<WorkflowVersionRecord> {
  const snapshot = await getWorkflowVersion(workflowId, version);
  if (!snapshot) {
    throw new Error(`Workflow version ${version} not found`);
  }

  const { nodes, edges } = snapshot.definition;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.workflowNode.deleteMany({ where: { workflowId } });
      if (nodes.length > 0) {
        await tx.workflowNode.createMany({
          data: nodes.map((n) => ({
            id: n.id,
            workflowId,
            type: n.type,
            name: n.name ?? null,
            positionX: n.positionX ?? 0,
            positionY: n.positionY ?? 0,
            configuration:
              n.configuration == null
                ? undefined
                : JSON.parse(JSON.stringify(n.configuration)),
          })),
        });
      }
      await tx.workflowEdge.deleteMany({ where: { workflowId } });
      if (edges.length > 0) {
        await tx.workflowEdge.createMany({
          data: edges.map((e) => ({
            id: e.id,
            workflowId,
            sourceNode: e.sourceNode,
            targetNode: e.targetNode,
            condition: e.condition ?? null,
          })),
        });
      }
    });
  } catch (err) {
    logError("Failed to restore workflow version", {
      workflowId,
      version,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }

  // The restore itself is a new state of record: append a snapshot so the
  // invariant "Workflow.version always has a matching snapshot" holds and the
  // chain of immutable versions keeps its linear history.
  logEvent("info", "Workflow version restored", { workflowId, version });
  return createWorkflowVersion(workflowId, {
    name: snapshot.name,
    description: snapshot.description,
    message: `Restored from v${version}`,
    definition: snapshot.definition,
    createdById,
  });
}