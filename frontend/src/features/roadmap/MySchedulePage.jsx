import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  SlidersHorizontal,
} from "lucide-react";
import EmptyState from "../../components/EmptyState.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";
import { adaptPlanSchedule } from "../../services/api.js";

export default function MySchedulePage() {
  const {
    activePlan,
    setActivePlan,
    planProgress,
    progressLoading,
    progressError,
    refreshPlanProgress,
    updateActivityProgress,
    setActivePage,
    notify,
  } = useWorkspace();

  const [dailyHours, setDailyHours] = useState("1.5");
  const [adapting, setAdapting] = useState(false);
  const [adaptError, setAdaptError] = useState("");
  const [lastMessage, setLastMessage] = useState("");
  const [savingItemId, setSavingItemId] = useState(null);

  const progressByItem = useMemo(
    () =>
      new Map(
        (planProgress?.entries || []).map((entry) => [
          entry.plan_item_id,
          entry,
        ])
      ),
    [planProgress]
  );

  useEffect(() => {
    if (activePlan?.available_hours_per_day != null) {
      setDailyHours(String(activePlan.available_hours_per_day));
    }
  }, [activePlan]);

  // Group all sessions by scheduled_date
  const dailySchedule = useMemo(() => {
    if (!activePlan?.items) return [];
    const byDate = new Map();
    for (const item of activePlan.items) {
      for (const session of item.sessions || []) {
        const key = session.scheduled_date;
        if (!byDate.has(key)) {
          byDate.set(key, {
            date: key,
            totalHours: 0,
            sessions: [],
          });
        }
        const day = byDate.get(key);
        day.totalHours = +(day.totalHours + session.scheduled_hours).toFixed(2);
        day.sessions.push({
          itemId: item.id,
          title: item.title,
          activityType: item.activity_type,
          sessionIndex: session.session_index,
          hours: session.scheduled_hours,
        });
      }
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [activePlan]);

  const unscheduledItems = useMemo(() => {
    if (!activePlan?.items) return [];
    return activePlan.items.filter(
      (item) => !item.sessions || item.sessions.length === 0
    );
  }, [activePlan]);

  async function handleProgressChange(item, nextStatus) {
    if (!activePlan) return;
    const current = progressByItem.get(item.id);
    setSavingItemId(item.id);
    try {
      await updateActivityProgress(activePlan.id, item.id, {
        status: nextStatus,
        hours_completed:
          nextStatus === "not_started"
            ? 0
            : current?.hours_completed > 0
              ? current.hours_completed
              : nextStatus === "completed"
                ? item.estimated_hours
                : 0,
        notes: current?.notes || null,
      });
      notify({
        type: "success",
        title: "Progress saved",
        message: `${item.title} marked ${nextStatus.replace("_", " ")}.`,
      });
    } catch (error) {
      notify({
        type: "error",
        title: "Could not save progress",
        message: error.message || "Progress update failed.",
      });
    } finally {
      setSavingItemId(null);
    }
  }

  async function handleAdaptSchedule(event) {
    event.preventDefault();
    if (!activePlan) return;
    setAdaptError("");
    setLastMessage("");

    const parsed = Number(dailyHours);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 24) {
      setAdaptError("Available study hours per day must be between 0.05 and 24.");
      return;
    }

    setAdapting(true);
    try {
      const updated = await adaptPlanSchedule(activePlan.id, {
        available_hours_per_day: parsed,
      });
      setActivePlan(updated);
      setLastMessage(
        updated.schedule_message || "Schedule adapted to updated daily hours."
      );
      notify({
        type: "success",
        title: "Schedule adapted",
        message:
          updated.schedule_message ||
          `Updated availability to ${parsed} hrs/day.`,
      });
    } catch (error) {
      const msg = error.message || "Could not adapt schedule.";
      setAdaptError(msg);
      notify({
        type: "error",
        title: "Schedule adaptation failed",
        message: msg,
      });
    } finally {
      setAdapting(false);
    }
  }

  if (!activePlan) {
    return (
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            Adaptive Study Schedule
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Adjust available daily hours and reschedule remaining learning activities without losing completed sessions.
          </p>
        </section>
        <EmptyState
          icon={CalendarDays}
          title="No active training plan to schedule"
          description="Create a personalized learning roadmap first, then return here to adapt daily hours and inspect session dates."
          actionLabel="Open Learning Roadmap"
          onAction={() => setActivePage("roadmap")}
        />
      </div>
    );
  }

  const totalScheduledHours = dailySchedule.reduce(
    (sum, day) => sum + day.totalHours,
    0
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            Adaptive Study Schedule
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Plan: <span className="text-on-surface font-medium">{activePlan.learner_goal}</span> ·{" "}
            {activePlan.start_date} to {activePlan.end_date}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge tone="primary" mono>
            {activePlan.available_hours_per_day} hrs/day ({activePlan.hours_per_week.toFixed(1)} hrs/wk)
          </StatusBadge>
        </div>
      </section>

      {/* Adaptive Scheduler Form + Progress Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <form
          onSubmit={handleAdaptSchedule}
          className="xl:col-span-7 bg-surface-card border border-outline rounded-lg p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-outline-subtle pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={18} className="text-primary" />
              <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                Adapt Daily Study Availability
              </h2>
            </div>
            <span className="font-mono text-[11px] text-secondary">
              PATCH /plans/&#123;id&#125;/schedule
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 flex flex-col gap-1.5">
              <label
                htmlFor="adapt-hours"
                className="font-label text-[12px] font-medium text-on-surface-variant"
              >
                Available study hours per day (0.05 – 24)
              </label>
              <input
                id="adapt-hours"
                type="number"
                min="0.05"
                max="24"
                step="0.05"
                value={dailyHours}
                onChange={(e) => setDailyHours(e.target.value)}
                className="rounded bg-surface border border-outline px-3 py-2 text-[14px] font-mono text-on-surface focus:border-primary focus:ring-0"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[0.5, 1, 1.5, 2, 3].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDailyHours(String(preset))}
                  className={`px-2.5 py-2 rounded border font-mono text-[12px] transition-colors ${
                    Number(dailyHours) === preset
                      ? "bg-primary-container border-primary text-on-primary-container"
                      : "bg-surface border-outline text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {preset}h
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={adapting}
              className="px-4 py-2 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2 shrink-0"
            >
              {adapting && <Loader2 size={14} className="animate-spin" />}
              <span>{adapting ? "Rescheduling..." : "Adapt Schedule"}</span>
            </button>
          </div>

          {lastMessage && (
            <div className="rounded-md border border-success/40 bg-success-container/30 p-3 text-[12px] text-on-success-container flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{lastMessage}</span>
            </div>
          )}

          {adaptError && (
            <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[12px] text-on-danger-container flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{adaptError}</span>
            </div>
          )}

          <p className="font-body text-[12px] text-on-surface-variant">
            Completed sessions and recorded progress hours in SQLite are preserved automatically when rescheduling. Required foundational &amp; production-critical topics are protected against silent deferral.
          </p>
        </form>

        <section className="xl:col-span-5 bg-surface-card border border-outline rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-outline-subtle pb-3">
            <h2 className="font-headline text-[16px] font-semibold text-on-surface">
              Learning Progress
            </h2>
            <StatusBadge
              tone={progressError ? "danger" : progressLoading ? "neutral" : "success"}
              mono
            >
              {progressLoading
                ? "Loading"
                : progressError
                  ? "Unavailable"
                  : `${planProgress?.completion_percentage ?? 0}% complete`}
            </StatusBadge>
          </div>

          <div className="p-3 rounded-md bg-surface border border-outline-subtle">
            {progressError ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-[12px] text-danger">{progressError}</p>
                <button
                  type="button"
                  onClick={() => refreshPlanProgress(activePlan.id)}
                  className="font-label text-[11px] text-secondary hover:underline"
                >
                  Retry progress
                </button>
              </div>
            ) : (
              <p className="text-[12px] text-on-surface-variant">
                {planProgress?.completed_items ?? 0} of{" "}
                {planProgress?.total_items ?? activePlan.items.length} activities completed. Updates are saved to SQLite.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[10px] uppercase text-on-surface-variant">
                Completed
              </p>
              <p className="font-mono text-[16px] font-semibold text-success tabular-nums">
                {planProgress?.completed_items ?? 0}
              </p>
            </div>
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[10px] uppercase text-on-surface-variant">
                Study Days
              </p>
              <p className="font-mono text-[16px] font-semibold text-on-surface tabular-nums">
                {dailySchedule.length}
              </p>
            </div>
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[10px] uppercase text-on-surface-variant">
                Scheduled Hrs
              </p>
              <p className="font-mono text-[16px] font-semibold text-secondary tabular-nums">
                {totalScheduledHours.toFixed(1)}h
              </p>
            </div>
            <div className="p-2.5 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[10px] uppercase text-on-surface-variant">
                Deferred Items
              </p>
              <p className="font-mono text-[16px] font-semibold text-warning tabular-nums">
                {unscheduledItems.length}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
        <div>
          <h2 className="font-headline text-[17px] font-semibold text-on-surface">
            Activity Progress
          </h2>
          <p className="font-body text-[12px] text-on-surface-variant">
            Update any activity status; changes are persisted for this plan.
          </p>
        </div>
        {progressError && (
          <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[12px] text-on-danger-container">
            {progressError}
          </div>
        )}
        {activePlan.items.length === 0 ? (
          <p className="py-5 text-center text-[13px] text-on-surface-variant">
            This plan has no activities to track.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {activePlan.items.map((item) => {
              const status =
                progressByItem.get(item.id)?.status || "not_started";
              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md bg-surface border border-outline-subtle"
                >
                  <div className="min-w-0">
                    <p className="font-label text-[13px] font-medium text-on-surface">
                      {item.title}
                    </p>
                    <p className="font-mono text-[11px] text-on-surface-variant">
                      {item.activity_type} · {item.estimated_hours} estimated hours
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-on-surface-variant">
                    <span>Status</span>
                    <select
                      aria-label={`Progress status for ${item.title}`}
                      value={status}
                      disabled={
                        progressLoading ||
                        Boolean(progressError) ||
                        savingItemId === item.id
                      }
                      onChange={(event) =>
                        handleProgressChange(item, event.target.value)
                      }
                      className="rounded bg-surface-card border border-outline px-2 py-1.5 text-[12px] text-on-surface focus:border-primary focus:ring-0 disabled:opacity-60"
                    >
                      <option value="not_started">Not started</option>
                      <option value="in_progress">In progress</option>
                      <option value="completed">Completed</option>
                    </select>
                    {savingItemId === item.id && (
                      <Loader2
                        size={14}
                        className="animate-spin text-primary"
                        aria-label="Saving progress"
                      />
                    )}
                  </label>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Day-by-Day Session Calendar */}
      <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-[17px] font-semibold text-on-surface">
              Scheduled Study Sessions
            </h2>
            <p className="font-body text-[12px] text-on-surface-variant">
              Daily breakdown capped at {activePlan.available_hours_per_day} hrs/day.
            </p>
          </div>
          <span className="font-mono text-[12px] text-on-surface-variant">
            {dailySchedule.length} active day(s)
          </span>
        </div>

        {dailySchedule.length === 0 ? (
          <p className="font-body text-[13px] text-on-surface-variant py-6 text-center">
            No sessions scheduled yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {dailySchedule.map((day) => {
              const pct = Math.min(
                100,
                (day.totalHours / activePlan.available_hours_per_day) * 100
              );
              return (
                <div
                  key={day.date}
                  className="p-4 rounded-md bg-surface border border-outline-subtle flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] font-semibold text-secondary">
                      {day.date}
                    </span>
                    <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                      {day.totalHours} / {activePlan.available_hours_per_day} hrs
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-surface-elevated overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    {day.sessions.map((s) => (
                      <div
                        key={`${s.itemId}-${s.sessionIndex}`}
                        className="p-2.5 rounded bg-surface-card border border-outline flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-label text-[12px] font-medium text-on-surface truncate">
                            {s.title}
                          </p>
                          <span className="font-mono text-[10px] uppercase text-on-surface-variant">
                            {s.activityType} · session #{s.sessionIndex + 1}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-primary shrink-0 tabular-nums">
                          <Clock size={11} />
                          {s.hours}h
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
