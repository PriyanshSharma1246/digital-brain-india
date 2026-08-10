/**
 * Phase 13.1 - UI helper unit tests (versioning panel mappers).
 */
import {
  toVersionListItem,
  versionLabel,
  formatVersionDate,
  versionSummary,
  summarizeDiff,
} from "../types";
import type { VersionListItem } from "../types";
import type { VersionDefinitionSnapshot, WorkflowVersionRecord } from "@/lib/workflow/types";

const baseRecord = (overrides: Partial<WorkflowVersionRecord> = {}): WorkflowVersionRecord => ({
  id: "v1",
  workflowId: "w",
  version: 1,
  name: "My Workflow",
  description: "desc",
  message: null,
  definition: {
    nodes: [{ id: "n1", type: "CHAT", configuration: null }],
    edges: [{ id: "e1", sourceNode: "n1", targetNode: "n2", condition: null }],
  },
  createdById: null,
  createdAt: "2026-02-10T13:00:00.000Z",
  ...overrides,
});

describe("Phase 13.1 - toVersionListItem", () => {
  test("maps record fields and counts nodes/edges", () => {
    const item = toVersionListItem(baseRecord(), 1);
    expect(item.id).toBe("v1");
    expect(item.version).toBe(1);
    expect(item.name).toBe("My Workflow");
    expect(item.message).toBeNull();
    expect(item.nodeCount).toBe(1);
    expect(item.edgeCount).toBe(1);
  });

  test("guards against missing definition", () => {
    const item = toVersionListItem(baseRecord({ definition: undefined as unknown as VersionDefinitionSnapshot }), 1);
    expect(item.nodeCount).toBe(0);
    expect(item.edgeCount).toBe(0);
  });
});

describe("Phase 13.1 - versionLabel", () => {
  test("current version => (current)", () => {
    expect(versionLabel(1, 1)).toBe("v1 (current)");
  });
  test("different from current => plain vX", () => {
    expect(versionLabel(1, 2)).toBe("v1");
  });
  test("no current => plain vX", () => {
    expect(versionLabel(3)).toBe("v3 (current)");
  });
});

describe("Phase 13.1 - formatVersionDate", () => {
  const now = new Date("2026-02-10T20:00:00.000Z");
  test("recent (<24h) => time string", () => {
    const iso = new Date("2026-02-10T19:30:00.000Z").toISOString();
    expect(formatVersionDate(iso, now)).toContain(":");
  });
  test("older (>=24h) => date string", () => {
    const iso = new Date("2026-02-09T19:30:00.000Z").toISOString();
    expect(formatVersionDate(iso, now)).toMatch(/Feb|2026/i);
  });
});

describe("Phase 13.1 - versionSummary", () => {
  test("uses message when present", () => {
    const item: VersionListItem = { id: "v1", version: 1, name: "W", message: "added nodes", createdAt: "", nodeCount: 0, edgeCount: 0 };
    expect(versionSummary(item)).toBe("added nodes");
  });
  test("defaults to Initial version for v1", () => {
    const item: VersionListItem = { id: "v1", version: 1, name: "W", message: null, createdAt: "", nodeCount: 0, edgeCount: 0 };
    expect(versionSummary(item)).toBe("Initial version");
  });
  test("defaults to Updated workflow otherwise", () => {
    const item: VersionListItem = { id: "v1", version: 2, name: "W", message: null, createdAt: "", nodeCount: 0, edgeCount: 0 };
    expect(versionSummary(item)).toBe("Updated workflow");
  });
});

describe("Phase 13.1 - summarizeDiff", () => {
  const c = (p: Partial<Parameters<typeof summarizeDiff>[0]> = {}) => ({
    addedNodes: 0, removedNodes: 0, modifiedNodes: 0,
    addedEdges: 0, removedEdges: 0, modifiedEdges: 0, ...p,
  });
  test("No changes when empty", () => {
    expect(summarizeDiff(c())).toBe("No changes");
  });
  test("pluralizes edits", () => {
    expect(summarizeDiff(c({ addedNodes: 2, removedNodes: 1, modifiedNodes: 2 }))).toBe("+2 nodes added, -1 nodes removed, 2 edits");
  });
});