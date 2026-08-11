/**
 * Phase 13.2 - Workflow Scheduler.
 */

import { prisma } from "@/lib/prisma";
import { executeWorkflow } from "./engine";
import { logEvent, logError } from "@/lib/logger";

export type ScheduleType = "once" | "hourly" | "daily" | "weekly" | "monthly" | "cron";

export type CreateScheduleInput = {
  workflowId: string;
  type: ScheduleType;
  cronExpression?: string;
  startAt: string;
  timezone?: string;
};

export type UpdateScheduleInput = {
  type?: ScheduleType;
  cronExpression?: string | null;
  timezone?: string;
  enabled?: boolean;
  nextRunAt?: string;
};

export type WorkflowSchedule = {
  id: string;
  workflowId: string;
  enabled: boolean;
  type: ScheduleType;
  cronExpression: string | null;
  timezone: string;
  nextRunAt: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ScheduledRunResult =
  | { kind: "executed"; runId: string; success: boolean }
  | { kind: "skipped"; reason: string }
  | { kind: "error"; error: string };

export type ValidationError = { field: string; message: string };

/* ------------------------------------------------------------------ */
/*  Lightweight cron parser (no runtime dependency)                   */
/* ------------------------------------------------------------------ */

function parseCronExpression(expr: string): { minute: number[]; hour: number[]; dayOfMonth: number[]; month: number[]; dayOfWeek: number[] } | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;

  const parseField = (raw: string, min: number, max: number): number[] | null => {
    if (raw === "*") {
      const all: number[] = [];
      for (let i = min; i <= max; i++) all.push(i);
      return all;
    }
    const values = new Set<number>();
    const segments = raw.split(",");
    for (const seg of segments) {
      let start: number;
      let end: number;
      let step = 1;
      if (seg.includes("/")) {
        const [rangePart, stepPart] = seg.split("/");
        step = Number(stepPart);
        if (!Number.isInteger(step) || step <= 0) return null;
        if (rangePart === "*") {
          for (let i = min; i <= max; i += step) values.add(i);
          continue;
        }
        [start, end] = rangePart.split("-").map(Number);
      } else if (seg.includes("-")) {
        [start, end] = seg.split("-").map(Number);
      } else {
        const v = Number(seg);
        if (!Number.isInteger(v) || v < min || v > max) return null;
        values.add(v);
        continue;
      }
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < min || end > max || start > end) return null;
      for (let i = start; i <= end; i += step) values.add(i);
    }
    return Array.from(values).sort((a, b) => a - b);
  };

  const minute = parseField(parts[0], 0, 59);
  const hour = parseField(parts[1], 0, 23);
  const dayOfMonth = parseField(parts[2], 1, 31);
  const month = parseField(parts[3], 1, 12);
  const dayOfWeek = parseField(parts[4], 0, 6);

  if (!minute || !hour || !dayOfMonth || !month || !dayOfWeek) return null;
  return { minute, hour, dayOfMonth, month, dayOfWeek };
}

export function matchesCron(date: Date, cronExpression: string): boolean {
  const parsed = parseCronExpression(cronExpression);
  if (!parsed) return false;
  const m = date.getUTCMinutes();
  const h = date.getUTCHours();
  const dom = date.getUTCDate();
  const mon = date.getUTCMonth() + 1;
  const dow = date.getUTCDay();
  return (
    parsed.minute.includes(m) &&
    parsed.hour.includes(h) &&
    parsed.dayOfMonth.includes(dom) &&
    parsed.month.includes(mon) &&
    parsed.dayOfWeek.includes(dow)
  );
}

/* ------------------------------------------------------------------ */
/*  Next-run calculation                                               */
/* ------------------------------------------------------------------ */

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

function toMinutePrecision(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), 0, 0));
}

export function calculateNextRun(
  type: ScheduleType,
  cronExpression: string | null,
  startAt: string,
  from: Date = new Date()
): string | null {
  const base = new Date(startAt);
  if (Number.isNaN(base.getTime())) return null;

  if (type === "once") {
    return base > from ? base.toISOString() : null;
  }

  const fromMin = toMinutePrecision(from);
  const baseMin = toMinutePrecision(base);
  let candidate = baseMin > fromMin ? baseMin : fromMin;

  if (type === "hourly") {
    candidate.setUTCMinutes(candidate.getUTCMinutes() + 1);
    return candidate.toISOString();
  }
  if (type === "daily") {
    candidate = addDays(candidate, 1);
    return candidate.toISOString();
  }
  if (type === "weekly") {
    candidate = addDays(candidate, 7);
    return candidate.toISOString();
  }
  if (type === "monthly") {
    candidate = addMonths(candidate, 1);
    return candidate.toISOString();
  }
  if (type === "cron") {
    if (!cronExpression) return null;
    for (let i = 0; i < 525600; i++) {
      candidate.setUTCMinutes(candidate.getUTCMinutes() + 1);
      if (matchesCron(candidate, cronExpression)) {
        return candidate.toISOString();
      }
    }
    return null;
  }
  return null;
}

export function shouldRun(schedule: WorkflowSchedule, now: Date = new Date()): boolean {
  if (!schedule.enabled) return false;
  if (!schedule.nextRunAt) return false;
  const next = new Date(schedule.nextRunAt);
  return Number.isNaN(next.getTime()) ? false : next <= now;
}

/* ------------------------------------------------------------------ */
/*  Validation                                                         */
/* ------------------------------------------------------------------ */

export function validateScheduleInput(input: CreateScheduleInput): ValidationError[] {
  const errors: ValidationError[] = [];
  const validTypes: ScheduleType[] = ["once", "hourly", "daily", "weekly", "monthly", "cron"];
  if (!validTypes.includes(input.type)) {
    errors.push({ field: "type", message: `Invalid schedule type. Must be one of: ${validTypes.join(", ")}` });
  }
  if (input.type === "cron") {
    const expr = input.cronExpression?.trim();
    if (!expr) {
      errors.push({ field: "cronExpression", message: "cronExpression is required when type is 'cron'" });
    } else if (!parseCronExpression(expr)) {
      errors.push({ field: "cronExpression", message: "Invalid cron expression. Expected 5 fields: minute hour dayOfMonth month dayOfWeek" });
    }
  }
  const start = new Date(input.startAt);
  if (Number.isNaN(start.getTime())) {
    errors.push({ field: "startAt", message: "Invalid startAt date" });
  }
  if (input.type === "once" && start <= new Date()) {
    errors.push({ field: "startAt", message: "startAt must be in the future for one-time schedules" });
  }
  if (input.timezone && !/^[A-Za-z_]+\/[A-Za-z_]+$/.test(input.timezone)) {
    errors.push({ field: "timezone", message: "timezone must be a valid IANA timezone (e.g. 'Asia/Kolkata')" });
  }
  return errors;
}

export function validateUpdateInput(input: UpdateScheduleInput): ValidationError[] {
  const errors: ValidationError[] = [];
  if (input.type && !["once", "hourly", "daily", "weekly", "monthly", "cron"].includes(input.type)) {
    errors.push({ field: "type", message: "Invalid schedule type" });
  }
  if (input.type === "cron" && !input.cronExpression) {
    errors.push({ field: "cronExpression", message: "cronExpression is required when type is 'cron'" });
  }
  if (input.cronExpression && !parseCronExpression(input.cronExpression)) {
    errors.push({ field: "cronExpression", message: "Invalid cron expression" });
  }
  if (input.timezone && !/^[A-Za-z_]+\/[A-Za-z_]+$/.test(input.timezone)) {
    errors.push({ field: "timezone", message: "timezone must be a valid IANA timezone" });
  }
  return errors;
}

/* ------------------------------------------------------------------ */
/*  Prisma-backed CRUD                                                 */
/* ------------------------------------------------------------------ */

export async function createSchedule(input: CreateScheduleInput): Promise<WorkflowSchedule> {
  const errors = validateScheduleInput(input);
  if (errors.length > 0) {
    throw new Error(errors.map((e) => `${e.field}: ${e.message}`).join("; "));
  }
  const existing = await prisma.workflowSchedule.findUnique({ where: { workflowId: input.workflowId } });
  if (existing) {
    throw new Error("A schedule already exists for this workflow. Delete it first.");
  }
  const nextRunAt = calculateNextRun(input.type, input.cronExpression ?? null, input.startAt);
  if (nextRunAt === null) {
    throw new Error("Unable to calculate next run time. Check startAt and schedule type.");
  }
  const row = await prisma.workflowSchedule.create({
    data: {
      workflowId: input.workflowId,
      type: input.type,
      cronExpression: input.cronExpression ?? null,
      timezone: input.timezone ?? "UTC",
      nextRunAt: new Date(nextRunAt),
      enabled: true,
    },
  });
  return toScheduleRecord(row);
}

export async function updateSchedule(workflowId: string, input: UpdateScheduleInput): Promise<WorkflowSchedule> {
  const errors = validateUpdateInput(input);
  if (errors.length > 0) {
    throw new Error(errors.map((e) => `${e.field}: ${e.message}`).join("; "));
  }
  const existing = await prisma.workflowSchedule.findUnique({ where: { workflowId } });
  if (!existing) {
    throw new Error("Schedule not found");
  }
  const data: Record<string, unknown> = {
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.cronExpression !== undefined ? { cronExpression: input.cronExpression } : {}),
    ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    updatedAt: new Date(),
  };
  const newType = input.type ?? existing.type;
  const newCron = input.cronExpression ?? existing.cronExpression;
  if (input.type !== undefined || input.cronExpression !== undefined || input.nextRunAt !== undefined) {
    const next = input.nextRunAt
      ? calculateNextRun(newType as ScheduleType, newCron ?? null, input.nextRunAt)
      : calculateNextRun(newType as ScheduleType, newCron ?? null, existing.nextRunAt.toISOString());
    if (next === null && newType !== "once") {
      throw new Error("Unable to calculate next run time with the updated schedule");
    }
    if (next !== null) data.nextRunAt = new Date(next);
  }
  const row = await prisma.workflowSchedule.update({ where: { workflowId }, data });
  return toScheduleRecord(row);
}

export async function deleteSchedule(workflowId: string): Promise<void> {
  await prisma.workflowSchedule.delete({ where: { workflowId } }).catch(() => {
    // Idempotent delete.
  });
}

export async function getSchedule(workflowId: string): Promise<WorkflowSchedule | null> {
  const row = await prisma.workflowSchedule.findUnique({ where: { workflowId } });
  return row ? toScheduleRecord(row) : null;
}

export async function listSchedules(): Promise<WorkflowSchedule[]> {
  const rows = await prisma.workflowSchedule.findMany({ orderBy: { nextRunAt: "asc" } });
  return rows.map(toScheduleRecord);
}

export async function listEnabledSchedules(): Promise<WorkflowSchedule[]> {
  const rows = await prisma.workflowSchedule.findMany({
    where: { enabled: true },
    orderBy: { nextRunAt: "asc" },
  });
  return rows.map(toScheduleRecord);
}

export async function pauseSchedule(workflowId: string): Promise<WorkflowSchedule> {
  const row = await prisma.workflowSchedule.update({
    where: { workflowId },
    data: { enabled: false, updatedAt: new Date() },
  });
  return toScheduleRecord(row);
}

export async function resumeSchedule(workflowId: string): Promise<WorkflowSchedule> {
  const existing = await prisma.workflowSchedule.findUnique({ where: { workflowId } });
  if (!existing) throw new Error("Schedule not found");
  const nextRunAt = calculateNextRun(existing.type as ScheduleType, existing.cronExpression, existing.nextRunAt.toISOString());
  if (nextRunAt === null) {
    throw new Error("Unable to calculate next run time after resume");
  }
  const row = await prisma.workflowSchedule.update({
    where: { workflowId },
    data: { enabled: true, nextRunAt: new Date(nextRunAt), updatedAt: new Date() },
  });
  return toScheduleRecord(row);
}

/* ------------------------------------------------------------------ */
/*  Scheduled execution                                                */
/* ------------------------------------------------------------------ */

export async function executeScheduledWorkflows(): Promise<ScheduledRunResult[]> {
  const now = new Date();
  const schedules = await listEnabledSchedules();
  const results: ScheduledRunResult[] = [];

  for (const schedule of schedules) {
    if (!shouldRun(schedule, now)) {
      results.push({ kind: "skipped", reason: "not yet due" });
      continue;
    }

    try {
      const result = await executeWorkflow(schedule.workflowId, undefined, undefined, {
        trigger: "SCHEDULE",
      });

      const next = calculateNextRun(schedule.type, schedule.cronExpression, schedule.nextRunAt, now);
      await prisma.workflowSchedule.update({
        where: { workflowId: schedule.workflowId },
        data: {
          lastRunAt: now,
          lastStatus: result.success ? "success" : "failed",
          nextRunAt: next ? new Date(next) : schedule.nextRunAt,
          updatedAt: now,
        },
      });

      results.push({ kind: "executed", runId: result.runId, success: result.success });
      logEvent("info", "Scheduled workflow executed", {
        workflowId: schedule.workflowId,
        scheduleId: schedule.id,
        runId: result.runId,
        success: result.success,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.workflowSchedule.update({
        where: { workflowId: schedule.workflowId },
        data: { lastRunAt: now, lastStatus: "failed", updatedAt: now },
      });
      results.push({ kind: "error", error: message });
      logError("Scheduled workflow execution failed", {
        workflowId: schedule.workflowId,
        scheduleId: schedule.id,
        error: message,
      });
    }
  }

  return results;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function toScheduleRecord(row: {
  id: string;
  workflowId: string;
  enabled: boolean;
  type: string;
  cronExpression: string | null;
  timezone: string;
  nextRunAt: Date;
  lastRunAt: Date | null;
  lastStatus: string | null;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowSchedule {
  return {
    id: row.id,
    workflowId: row.workflowId,
    enabled: row.enabled,
    type: row.type as WorkflowSchedule["type"],
    cronExpression: row.cronExpression,
    timezone: row.timezone,
    nextRunAt: row.nextRunAt.toISOString(),
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    lastStatus: row.lastStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/*  Background runner (called from instrumentation.ts)                */
/* ------------------------------------------------------------------ */

let workflowTimer: ReturnType<typeof setInterval> | null = null;
let workflowStarted = false;

/** Starts the workflow scheduler (idempotent). */
export function startWorkflowScheduler(tickIntervalMs = 60_000): void {
  if (workflowStarted) return;
  if (typeof window !== "undefined") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  workflowStarted = true;

  workflowTimer = setInterval(() => {
    void executeScheduledWorkflows();
  }, tickIntervalMs);
  if (typeof workflowTimer.unref === "function") workflowTimer.unref();
}

/** Stops the workflow scheduler (mainly for tests). */
export function stopWorkflowScheduler(): void {
  if (workflowTimer) {
    clearInterval(workflowTimer);
    workflowTimer = null;
  }
  workflowStarted = false;
}

