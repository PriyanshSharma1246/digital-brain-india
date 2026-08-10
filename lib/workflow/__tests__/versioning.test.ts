/**
 * Phase 13.1 - Workflow Versioning unit tests.
 */
import {
  buildWorkflowDefinition,
  computeNextVersion,
  createWorkflowVersion,
  createWorkflowVersionIfChanged,
  diffWorkflowDefinitions,
  isSnapshotEqual,
  snapshotDefinition,
  workflowRowToDefinition,
  type CreateVersionOptions,
} from "../versioning";
import type {
  VersionDefinitionSnapshot,
  WorkflowDefinition,
  WorkflowNode,
  WorkflowEdge,
} from "@/lib/workflow/types";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Avoid constructing a real PrismaClient (no database in unit tests).
jest.mock("@/lib/prisma", () => ({
  prisma: {
    workflow: { findUnique: jest.fn() },
    workflowVersion: { findFirst: jest.fn(), count: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock("@/lib/logger", () => ({ logEvent: jest.fn(), logError: jest.fn() }));

import { prisma } from "@/lib/prisma";

function mkNode(p: Partial<WorkflowNode> = {}): WorkflowNode {
  return { id: "n1", name: "Node", type: "CHAT", positionX: 0, positionY: 0, configuration: null, ...p };
}
function mkEdge(p: Partial<WorkflowEdge> = {}): WorkflowEdge {
  return { id: "e1", workflowId: "w", sourceNode: "n1", targetNode: "n2", condition: null, ...p };
}
function mkDef(nodes: WorkflowNode[] = [mkNode()], edges: WorkflowEdge[] = []): WorkflowDefinition {
  return { id: "w", name: "W", ownerId: "u", status: "draft", version: 1, nodes, edges };
}

describe("Phase 13.1 - snapshot transforms", () => {
  test("workflowRowToDefinition maps a row + attaches workflowId", () => {
    const row = {
      id: "w", name: "W", description: "d", ownerId: "u", status: "active", version: 3,
      nodes: [{ id: "n1", name: "A", type: "CHAT", positionX: 1, positionY: 2, configuration: { x: 1 } }],
      edges: [{ id: "e1", sourceNode: "n1", targetNode: "n2", condition: null }],
    };
    const def = workflowRowToDefinition(row as any);
    expect(def.id).toBe("w");
    expect(def.version).toBe(3);
    expect(def.description).toBe("d");
    expect(def.nodes[0].workflowId).toBe("w");
    expect(def.nodes[0].configuration).toEqual({ x: 1 });
    expect(def.edges[0].workflowId).toBe("w");
  });

  test("snapshotDefinition strips workflowId", () => {
    const def = mkDef([mkNode({ id: "n1", workflowId: "w" })], [mkEdge({ id: "e1", workflowId: "w" })]);
    const snap = snapshotDefinition(def);
    expect(snap.nodes[0].workflowId).toBeUndefined();
    expect(snap.edges[0].workflowId).toBeUndefined();
    expect(snap.nodes[0].id).toBe("n1");
  });

  test("buildWorkflowDefinition re-attaches workflowId + version", () => {
    const snap = snapshotDefinition(mkDef([mkNode({ id: "n1" })], [mkEdge({ id: "e1" })]));
    const rebuilt = buildWorkflowDefinition(
      { id: "w", name: "W", description: null, ownerId: "u", status: "active", version: 5 }, snap
    );
    expect(rebuilt.version).toBe(5);
    expect(rebuilt.nodes[0].workflowId).toBe("w");
    expect(rebuilt.edges[0].workflowId).toBe("w");
  });
});

describe("Phase 13.1 - version numbering", () => {
  test("computeNextVersion starts at 1", () => {
    expect(computeNextVersion([])).toBe(1);
  });
  test("computeNextVersion bumps past the max", () => {
    expect(computeNextVersion([1])).toBe(2);
    expect(computeNextVersion([1, 2, 3])).toBe(4);
    expect(computeNextVersion([5, 2, 9, 1])).toBe(10);
  });
});

describe("Phase 13.1 - snapshot equality is order-independent", () => {
  test("equal regardless of node/edge order", () => {
    const def = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2", type: "LLM" })], [mkEdge({ id: "e1", sourceNode: "n1", targetNode: "n2" })]);
    const snap = snapshotDefinition(def);
    const reversed: VersionDefinitionSnapshot = { nodes: [snap.nodes[1], snap.nodes[0]], edges: [...snap.edges] };
    expect(isSnapshotEqual(snap, reversed)).toBe(true);
  });

  test("differing configuration is not equal", () => {
    const a: VersionDefinitionSnapshot = { nodes: [mkNode({ id: "n1", configuration: { prompt: "a" } })], edges: [] };
    const b: VersionDefinitionSnapshot = { nodes: [mkNode({ id: "n1", configuration: { prompt: "b" } })], edges: [] };
    expect(isSnapshotEqual(a, b)).toBe(false);
  });
});

describe("Phase 13.1 - diffWorkflowDefinitions", () => {
  test("identical => empty diff", () => {
    const def = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2", type: "LLM" })], [mkEdge({ id: "e1" })]);
    const diff = diffWorkflowDefinitions(def, def);
    expect(diff.isEmpty).toBe(true);
    expect(diff.addedNodes).toHaveLength(0);
    expect(diff.removedNodes).toHaveLength(0);
    expect(diff.modifiedNodes).toHaveLength(0);
    expect(diff.addedEdges).toHaveLength(0);
    expect(diff.removedEdges).toHaveLength(0);
    expect(diff.modifiedEdges).toHaveLength(0);
    expect(diff.nodeCount).toEqual({ from: 2, to: 2 });
  });

  test("adding a node => addedNodes", () => {
    const from = mkDef([mkNode({ id: "n1" })]);
    const to = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2", type: "LLM" })]);
    const diff = diffWorkflowDefinitions(from, to);
    expect(diff.isEmpty).toBe(false);
    expect(diff.addedNodes).toHaveLength(1);
    expect(diff.addedNodes[0]).toMatchObject({ id: "n2", kind: "added", type: "LLM" });
  });

  test("removing a node => removedNodes", () => {
    const from = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2" })]);
    const to = mkDef([mkNode({ id: "n1" })]);
    const diff = diffWorkflowDefinitions(from, to);
    expect(diff.removedNodes).toHaveLength(1);
    expect(diff.removedNodes[0]).toMatchObject({ id: "n2", kind: "removed" });
  });

  test("configuration change => modifiedNodes.configuration", () => {
    const from = mkDef([mkNode({ id: "n1", configuration: { prompt: "a" } })]);
    const to = mkDef([mkNode({ id: "n1", configuration: { prompt: "b" } })]);
    const diff = diffWorkflowDefinitions(from, to);
    expect(diff.modifiedNodes[0].kind).toBe("modified");
    expect(diff.modifiedNodes[0].changed).toContain("configuration");
  });

  test("name change => modifiedNodes.name", () => {
    const from = mkDef([mkNode({ id: "n1", name: "A" })]);
    const to = mkDef([mkNode({ id: "n1", name: "B" })]);
    const diff = diffWorkflowDefinitions(from, to);
    expect(diff.modifiedNodes[0].changed).toContain("name");
  });

  test("edge target change => modifiedEdges.targetNode", () => {
    const from = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2" })], [mkEdge({ id: "e1", targetNode: "n2" })]);
    const to = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2" })], [mkEdge({ id: "e1", targetNode: "n2", sourceNode: "n1" })]);
    expect(diffWorkflowDefinitions(from, to).modifiedEdges).toHaveLength(0);
    const changed = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2" }), mkNode({ id: "n3" })], [
      mkEdge({ id: "e1", sourceNode: "n1", targetNode: "n3" }),
    ]);
    const diff = diffWorkflowDefinitions(from, changed);
    expect(diff.modifiedEdges).toHaveLength(1);
    expect(diff.modifiedEdges[0].changed).toContain("targetNode");
  });

  test("adding an edge => addedEdges", () => {
    const from = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2" })], []);
    const to = mkDef([mkNode({ id: "n1" }), mkNode({ id: "n2" })], [mkEdge({ id: "e1", sourceNode: "n1", targetNode: "n2" })]);
    const diff = diffWorkflowDefinitions(from, to);
    expect(diff.addedEdges).toHaveLength(1);
    expect(diff.addedEdges[0]).toMatchObject({ id: "e1", kind: "added" });
  });
});

describe("Phase 13.1 - createWorkflowVersionIfChanged", () => {
  const mocked = prisma as unknown as {
    workflow: { findUnique: jest.Mock };
    workflowVersion: { findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  beforeEach(() => jest.clearAllMocks());

  test("not-found when workflow missing", async () => {
    mocked.workflow.findUnique.mockResolvedValue(null);
    const res = await createWorkflowVersionIfChanged("w", { name: "W", definition: { nodes: [], edges: [] } });
    expect(res).toEqual({ created: null, reason: "not-found" });
  });

  test("unchanged when snapshot matches current", async () => {
    const def: VersionDefinitionSnapshot = { nodes: [mkNode({ id: "n1", configuration: { prompt: "a" } })], edges: [] };
    const row = {
      id: "v1", workflowId: "w", version: 1, name: "W", description: null, message: "Saved version",
      definition: JSON.parse(JSON.stringify(def)), createdById: null, createdAt: new Date().toISOString(),
    };
    mocked.workflow.findUnique.mockResolvedValue({ id: "w", ownerId: "u", status: "draft" });
    mocked.workflowVersion.findFirst.mockResolvedValue(row);
    const res = await createWorkflowVersionIfChanged("w", { name: "W", description: null, definition: def });
    expect(res).toEqual({ created: null, reason: "unchanged" });
  });

  test("created when definition differs", async () => {
    const opts: CreateVersionOptions = { name: "W", definition: { nodes: [mkNode({ id: "n1", configuration: { prompt: "a" } })], edges: [] } };
    mocked.workflow.findUnique.mockResolvedValue({ id: "w", ownerId: "u", status: "draft" });
    mocked.workflowVersion.findFirst.mockResolvedValue({
      id: "v1", workflowId: "w", version: 1, name: "W", description: null, message: "Saved version",
      definition: { nodes: [mkNode({ id: "n1", configuration: { prompt: "old" } })], edges: [] }, createdById: null, createdAt: new Date().toISOString(),
    });
    const createdRow = {
      id: "v2", workflowId: "w", version: 2, name: "W", description: null, message: "Saved version",
      definition: opts.definition, createdById: null, createdAt: new Date().toISOString(),
    };
    mocked.$transaction.mockImplementation(async (cb: any) => cb({
      workflowVersion: { count: jest.fn().mockResolvedValue(1), create: jest.fn().mockResolvedValue(createdRow) },
      workflow: { update: jest.fn().mockResolvedValue({ id: "w", version: 2 }) },
    }));
    const res = await createWorkflowVersionIfChanged("w", opts);
    expect(res.reason).toBe("created");
    expect(res.created?.version).toBe(2);
    expect(mocked.$transaction).toHaveBeenCalledTimes(1);
  });
});

describe("Phase 13.1 - createWorkflowVersion", () => {
  const mocked = prisma as unknown as { $transaction: jest.Mock };
  beforeEach(() => jest.clearAllMocks());

  test("computes next version and persists snapshot", async () => {
    const createdRow = {
      id: "v1", workflowId: "w", version: 1, name: "W", description: null, message: "Saved version",
      definition: { nodes: [], edges: [] }, createdById: null, createdAt: new Date().toISOString(),
    };
    mocked.$transaction.mockImplementation(async (cb: any) => cb({
      workflowVersion: { count: jest.fn().mockResolvedValue(0), create: jest.fn().mockResolvedValue(createdRow) },
      workflow: { update: jest.fn().mockResolvedValue({}) },
    }));
    const record = await createWorkflowVersion("w", { name: "W", definition: { nodes: [], edges: [] } });
    expect(record.version).toBe(1);
  });
});