"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, Globe, Pause, Play, Plus, Trash2, X } from "lucide-react";
import type { WorkflowSchedule } from "@/lib/workflow/scheduler";

type Props = {
  workflowId: string;
  isOpen: boolean;
  onClose: () => void;
  onChanged: () => void;
};

type FormState = {
  type: WorkflowSchedule["type"];
  cronExpression: string;
  startAt: string;
  timezone: string;
};

const FREQUENCIES: { value: WorkflowSchedule["type"]; label: string }[] = [
  { value: "once", label: "Once" },
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "cron", label: "Cron" },
];

const TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Australia/Sydney",
];

const emptyForm: FormState = {
  type: "daily",
  cronExpression: "0 * * * *",
  startAt: new Date().toISOString().slice(0, 16),
  timezone: "UTC",
};

export default function SchedulePanel({ workflowId, isOpen, onClose, onChanged }: Props) {
  const [schedule, setSchedule] = useState<WorkflowSchedule | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/schedule`);
      const json = await res.json();
      if (res.ok && json.success && json.schedule) {
        setSchedule(json.schedule);
        setForm({
          type: json.schedule.type,
          cronExpression: json.schedule.cronExpression ?? "0 * * * *",
          startAt: new Date(json.schedule.nextRunAt).toISOString().slice(0, 16),
          timezone: json.schedule.timezone,
        });
        setEditing(true);
      } else {
        setSchedule(null);
        setEditing(false);
        setForm(emptyForm);
      }
    } catch {
      setError("Failed to load schedule");
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  useEffect(() => {
    if (!isOpen) return;
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => {
      clearTimeout(id);
    };
  }, [isOpen, load]);
  const handleCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to create schedule");
      setSchedule(json.schedule);
      setEditing(true);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/schedule`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: form.type,
          cronExpression: form.type === "cron" ? form.cronExpression : null,
          timezone: form.timezone,
          nextRunAt: new Date(form.startAt).toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to update schedule");
      setSchedule(json.schedule);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete this schedule?")) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/schedule`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to delete schedule");
      setSchedule(null);
      setEditing(false);
      setForm(emptyForm);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePause = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/schedule/pause`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to pause");
      setSchedule(json.schedule);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResume = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/schedule/resume`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error ?? "Failed to resume");
      setSchedule(json.schedule);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const isCron = form.type === "cron";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex h-[90vh] max-h-[600px] w-full max-w-lg flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Calendar size={18} className="text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-100">Schedule</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          {loading ? (
            <p className="text-xs text-slate-500">Loading schedule...</p>
          ) : schedule ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-3">
                  <div className="text-slate-500">Frequency</div>
                  <div className="mt-1 font-medium text-slate-200">{schedule.type.toUpperCase()}</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-3">
                  <div className="text-slate-500">Status</div>
                  <div className="mt-1 font-medium text-slate-200">{schedule.enabled ? "Enabled" : "Paused"}</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-3">
                  <div className="text-slate-500">Next Run</div>
                  <div className="mt-1 font-medium text-slate-200">{new Date(schedule.nextRunAt).toLocaleString()}</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-3">
                  <div className="text-slate-500">Last Run</div>
                  <div className="mt-1 font-medium text-slate-200">
                    {schedule.lastRunAt ? new Date(schedule.lastRunAt).toLocaleString() : "�"}
                  </div>
                </div>
                <div className="col-span-2 rounded-lg border border-slate-800 bg-slate-800/40 p-3">
                  <div className="text-slate-500">Last Status</div>
                  <div className="mt-1 font-medium text-slate-200">{schedule.lastStatus ?? "�"}</div>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-400">Frequency</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as FormState["type"] }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  >
                    {FREQUENCIES.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {isCron && (
                  <div>
                    <label className="text-xs font-medium text-slate-400">Cron Expression</label>
                    <input
                      value={form.cronExpression}
                      onChange={(e) => setForm((f) => ({ ...f, cronExpression: e.target.value }))}
                      placeholder="0 * * * *"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Format: minute hour dayOfMonth month dayOfWeek</p>
                  </div>
                )}

                <div>
                  <label className="text-xs font-medium text-slate-400">Start / Next Run (UTC)</label>
                  <input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-400 flex items-center gap-1">
                    <Globe size={12} /> Timezone
                  </label>
                  <select
                    value={form.timezone}
                    onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">No schedule configured. Create one to enable automatic execution.</p>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-400">Frequency</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as FormState["type"] }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  >
                    {FREQUENCIES.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                {isCron && (
                  <div>
                    <label className="text-xs font-medium text-slate-400">Cron Expression</label>
                    <input
                      value={form.cronExpression}
                      onChange={(e) => setForm((f) => ({ ...f, cronExpression: e.target.value }))}
                      placeholder="0 * * * *"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Format: minute hour dayOfMonth month dayOfWeek</p>
                  </div>
                )}

                <div>
                  <label className="text-xs font-medium text-slate-400">Start Time (UTC)</label>
                  <input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-400 flex items-center gap-1">
                    <Globe size={12} /> Timezone
                  </label>
                  <select
                    value={form.timezone}
                    onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                {error && <p className="text-xs text-red-400">{error}</p>}
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-800 px-5 py-4">
          <div className="flex items-center justify-between">
            <div>
              {schedule?.enabled ? (
                <span className="flex items-center gap-1 text-xs text-emerald-400">
                  <Play size={12} /> Active
                </span>
              ) : schedule ? (
                <span className="flex items-center gap-1 text-xs text-amber-400">
                  <Pause size={12} /> Paused
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {schedule && (
                <>
                  {schedule.enabled ? (
                    <button
                      type="button"
                      onClick={handlePause}
                      disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      <Pause size={14} /> Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResume}
                      disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      <Play size={14} /> Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={saving}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-800 text-red-400 transition hover:bg-red-950/40 disabled:opacity-60"
                    title="Delete schedule"
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              )}
              {editing ? (
                <button
                  type="button"
                  onClick={handleUpdate}
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Update"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  <Plus size={14} />
                  {saving ? "Creating..." : "Create"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}



