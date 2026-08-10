/**
 * Phase 13.2 - Workflow Scheduler unit tests.
 */
import {
  calculateNextRun,
  matchesCron,
  shouldRun,
  validateScheduleInput,
  validateUpdateInput,
  type ScheduleType,
  type WorkflowSchedule,
} from "../scheduler";

type PartialSchedule = Partial<WorkflowSchedule>;

function makeSchedule(overrides: PartialSchedule = {}): WorkflowSchedule {
  return {
    id: "s1",
    workflowId: "w1",
    enabled: true,
    type: "daily",
    cronExpression: null,
    timezone: "UTC",
    nextRunAt: new Date(Date.now() + 60_000).toISOString(),
    lastRunAt: null,
    lastStatus: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("Phase 13.2 - cron parsing", () => {
  test("matchesCron returns true for exact match", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 10, 5));
    expect(matchesCron(d, "5 10 1 1 *")).toBe(true);
  });

  test("matchesCron returns false for non-match", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 10, 6));
    expect(matchesCron(d, "5 10 1 1 *")).toBe(false);
  });

  test("matchesCron handles wildcards", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 10, 5));
    expect(matchesCron(d, "* * * * *")).toBe(true);
  });

  test("matchesCron handles ranges", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 10, 5));
    expect(matchesCron(d, "1-10 * * * *")).toBe(true);
  });

  test("matchesCron handles steps", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 10, 0));
    expect(matchesCron(d, "0 */2 * * *")).toBe(true);
  });

  test("matchesCron handles lists", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 0, 0));
    expect(matchesCron(d, "0 0,12 * * *")).toBe(true);
  });

  test("matchesCron rejects invalid expressions", () => {
    const d = new Date(Date.UTC(2025, 0, 1, 10, 5));
    expect(matchesCron(d, "bad")).toBe(false);
  });
});

describe("Phase 13.2 - calculateNextRun", () => {
  test("once returns future startAt and null for past", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(calculateNextRun("once", null, future)).not.toBeNull();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(calculateNextRun("once", null, past)).toBeNull();
  });

  test("hourly returns next minute", () => {
    const result = calculateNextRun("hourly", null, new Date().toISOString());
    expect(result).not.toBeNull();
    const d = new Date(result!);
    const now = new Date();
    expect(d.getUTCHours()).toBeGreaterThanOrEqual(now.getUTCHours());
  });

  test("daily returns next day", () => {
    const result = calculateNextRun("daily", null, new Date().toISOString());
    expect(result).not.toBeNull();
    const d = new Date(result!);
    const now = new Date();
    const diffDays = Math.round((d.getTime() - now.getTime()) / 86_400_000);
    expect(diffDays).toBeGreaterThanOrEqual(1);
  });

  test("weekly returns 7 days ahead", () => {
    const result = calculateNextRun("weekly", null, new Date().toISOString());
    expect(result).not.toBeNull();
    const d = new Date(result!);
    const now = new Date();
    const diffDays = Math.round((d.getTime() - now.getTime()) / 86_400_000);
    expect(diffDays).toBeGreaterThanOrEqual(7);
  });

  test("monthly returns next month", () => {
    const result = calculateNextRun("monthly", null, new Date().toISOString());
    expect(result).not.toBeNull();
    const d = new Date(result!);
    const now = new Date();
    expect(d.getUTCMonth()).toBeGreaterThanOrEqual(now.getUTCMonth());
  });

  test("cron returns matching time", () => {
    const now = new Date(Date.UTC(2025, 0, 1, 10, 0));
    const result = calculateNextRun("cron", "0 12 * * *", now.toISOString(), now);
    expect(result).not.toBeNull();
    const d = new Date(result!);
    expect(d.getUTCHours()).toBe(12);
    expect(d.getUTCMinutes()).toBe(0);
  });

  test("cron returns null for invalid expression", () => {
    expect(calculateNextRun("cron", "invalid", new Date().toISOString())).toBeNull();
  });
});

describe("Phase 13.2 - shouldRun", () => {
  test("returns false when disabled", () => {
    expect(shouldRun(makeSchedule({ enabled: false }))).toBe(false);
  });

  test("returns false when nextRunAt is in the future", () => {
    const future = new Date(Date.now() + 3600_000).toISOString();
    expect(shouldRun(makeSchedule({ nextRunAt: future }))).toBe(false);
  });

  test("returns true when nextRunAt is in the past", () => {
    const past = new Date(Date.now() - 3600_000).toISOString();
    expect(shouldRun(makeSchedule({ nextRunAt: past }))).toBe(true);
  });

  test("returns false when nextRunAt is empty", () => {
    expect(shouldRun(makeSchedule({ nextRunAt: "" }))).toBe(false);
  });
});

describe("Phase 13.2 - validateScheduleInput", () => {
  test("rejects invalid type", () => {
    const errors = validateScheduleInput({ workflowId: "w1", type: "bad" as ScheduleType, startAt: new Date().toISOString() });
    expect(errors.some((e) => e.field === "type")).toBe(true);
  });

  test("rejects cron without expression", () => {
    const errors = validateScheduleInput({ workflowId: "w1", type: "cron", startAt: new Date().toISOString() });
    expect(errors.some((e) => e.field === "cronExpression")).toBe(true);
  });

  test("rejects invalid cron expression", () => {
    const errors = validateScheduleInput({
      workflowId: "w1",
      type: "cron",
      cronExpression: "bad",
      startAt: new Date().toISOString(),
    });
    expect(errors.some((e) => e.field === "cronExpression")).toBe(true);
  });

  test("rejects past one-time schedule", () => {
    const errors = validateScheduleInput({ workflowId: "w1", type: "once", startAt: new Date(Date.now() - 1000).toISOString() });
    expect(errors.some((e) => e.field === "startAt")).toBe(true);
  });

  test("rejects invalid timezone", () => {
    const errors = validateScheduleInput({
      workflowId: "w1",
      type: "daily",
      startAt: new Date().toISOString(),
      timezone: "bad",
    });
    expect(errors.some((e) => e.field === "timezone")).toBe(true);
  });

  test("accepts valid daily schedule", () => {
    const errors = validateScheduleInput({ workflowId: "w1", type: "daily", startAt: new Date(Date.now() + 1000).toISOString() });
    expect(errors.length).toBe(0);
  });
});

describe("Phase 13.2 - validateUpdateInput", () => {
  test("rejects invalid type", () => {
    const errors = validateUpdateInput({ type: "bad" as ScheduleType });
    expect(errors.some((e) => e.field === "type")).toBe(true);
  });

  test("rejects cron type without expression", () => {
    const errors = validateUpdateInput({ type: "cron" });
    expect(errors.some((e) => e.field === "cronExpression")).toBe(true);
  });

  test("rejects invalid cron expression", () => {
    const errors = validateUpdateInput({ cronExpression: "bad" });
    expect(errors.some((e) => e.field === "cronExpression")).toBe(true);
  });
});
