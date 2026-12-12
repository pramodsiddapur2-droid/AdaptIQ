import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Repeat,
  Wrench,
} from "lucide-react";
import EmptyState from "../../components/EmptyState.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";

export default function PracticeRevisionPage({ mode = "practice" }) {
  const {
    activePlan,
    planProgress,
    progressLoading,
    progressError,
    updateActivityProgress,
    setActivePage,
    notify,
  } = useWorkspace();

  const [savingItemId, setSavingItemId] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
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

  const practiceItems = useMemo(() => {
    if (!activePlan?.items) return [];
    return activePlan.items.filter((i) => i.activity_type === "practice");
  }, [activePlan]);

  const revisionItems = useMemo(() => {
    if (!activePlan?.items) return [];
    return activePlan.items.filter((i) => i.activity_type === "revision");
  }, [activePlan]);

  async function handleAttemptProgressUpdate(item) {
    if (!activePlan) return;
    setSavingItemId(item.id);
    try {
      const current = progressByItem.get(item.id);
      await updateActivityProgress(activePlan.id, item.id, {
        status: "completed",
        hours_completed:
          current?.hours_completed > 0
            ? current.hours_completed
            : item.estimated_hours,
        notes:
          mode === "revision"
            ? "Marked from Revision Centre"
            : "Marked from Practice & Quizzes",
      });
      notify({
        type: "success",
        title: "Progress saved",
        message: `${item.title} marked completed.`,
      });
    } catch (error) {
      notify({
        type: "error",
        title: "Progress update error",
        message: error.message,
      });
    } finally {
      setSavingItemId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            {mode === "revision"
              ? "Revision Centre & Spaced Retention"
              : "Learning doesn’t end when the lesson does."}
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Practice exercises and revision checkpoints generated from your active training plan.
          </p>
        </div>

        <StatusBadge
          tone={
            !activePlan || progressLoading
              ? "neutral"
              : progressError
                ? "danger"
                : planProgress
                  ? "success"
                  : "warning"
          }
          mono
        >
          {!activePlan
            ? "No active plan"
            : progressLoading
              ? "Loading progress"
              : progressError || !planProgress
                ? "Progress unavailable"
                : `${planProgress.completion_percentage}% complete`}
        </StatusBadge>
      </section>

      {progressError && (
        <section className="p-3 rounded-md bg-danger-container/30 border border-danger/40 text-[12px] text-on-danger-container">
          Could not retrieve saved progress: {progressError}
        </section>
      )}

      {/* Top Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Practice Exercises
          </span>
          <span className="font-display text-[30px] font-bold text-secondary tabular-nums">
            {activePlan ? practiceItems.length : "—"}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {activePlan ? "From the active learning plan" : "No active plan"}
          </span>
        </article>
        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Revision Checkpoints
          </span>
          <span className="font-display text-[30px] font-bold text-success tabular-nums">
            {activePlan ? revisionItems.length : "—"}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {activePlan ? "From the active learning plan" : "No active plan"}
          </span>
        </article>
        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Next Practice Focus
          </span>
          <span className="font-title text-[15px] font-semibold text-on-surface pt-1 truncate">
            {practiceItems[0]?.title || "No active plan"}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {practiceItems[0]
              ? `${practiceItems[0].estimated_hours}h scheduled`
              : "Create a plan in Roadmap"}
          </span>
        </article>
        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Plan Completion
          </span>
          <span
            className={`font-title text-[15px] font-semibold pt-1 ${
              activePlan && planProgress && !progressError && !progressLoading
                ? "text-success"
                : "text-on-surface-variant"
            }`}
          >
            {!activePlan
              ? "—"
              : progressLoading
                ? "Loading..."
                : progressError || !planProgress
                  ? "Unavailable"
                  : `${planProgress.completion_percentage}%`}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {!activePlan
              ? "No active plan"
              : progressError || !planProgress
                ? "Progress unavailable"
                : `${planProgress.completed_items} of ${planProgress.total_items} activities completed`}
          </span>
        </article>
      </section>

      {!activePlan ? (
        <EmptyState
          icon={mode === "revision" ? Repeat : ClipboardCheck}
          title="No active plan activities yet"
          description="Generate a personalized learning plan first so AdaptIQ can surface your practice exercises and revision checkpoints."
          actionLabel="Go to Learning Roadmap"
          onAction={() => setActivePage("roadmap")}
        />
      ) : (
        <>
          {/* Practice Activities + Interactive Concept Check Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <section className="xl:col-span-7 bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Wrench size={18} className="text-secondary" />
                  <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                    Plan Practice Activities ({practiceItems.length})
                  </h2>
                </div>
                <StatusBadge tone="secondary">From Active Plan</StatusBadge>
              </div>

              <div className="flex flex-col gap-3">
                {practiceItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-md bg-surface border border-outline-subtle flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[14px] font-semibold text-on-surface">
                        {item.title}
                      </span>
                      <span className="font-mono text-[11px] text-secondary tabular-nums">
                        {item.estimated_hours} hrs
                      </span>
                    </div>
                    <p className="font-body text-[13px] text-on-surface-variant">
                      {item.practice_activity || item.learning_objective}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1 font-mono text-[11px] text-on-surface-variant">
                      <span>
                        {item.sessions?.length > 0
                          ? `Scheduled: ${item.sessions.map((s) => s.scheduled_date).join(", ")}`
                          : "Currently deferred"}
                      </span>
                      <button
                        type="button"
                        disabled={
                          savingItemId === item.id ||
                          progressLoading ||
                          progressByItem.get(item.id)?.status === "completed"
                        }
                        onClick={() => handleAttemptProgressUpdate(item)}
                        className="px-2.5 py-1 rounded bg-surface-elevated border border-outline text-on-surface font-label text-[11px] hover:border-primary disabled:opacity-50"
                      >
                        {savingItemId === item.id
                          ? "Saving..."
                          : progressByItem.get(item.id)?.status === "completed"
                            ? "Completed"
                            : "Log Completion"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Right: Concept Check Preview + Retention Curve */}
            <section className="xl:col-span-5 bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                    Knowledge Retention Model
                  </h2>
                  <p className="font-body text-[12px] text-on-surface-variant">
                    Illustrative spaced repetition curve (Preview)
                  </p>
                </div>
                <StatusBadge tone="neutral">Preview</StatusBadge>
              </div>

              <div className="bg-surface border border-outline-subtle rounded-md p-3">
                <svg
                  viewBox="0 0 360 150"
                  className="w-full h-36"
                  aria-label="Illustrative retention curve"
                >
                  <line x1="30" y1="20" x2="345" y2="20" stroke="var(--color-outline-subtle)" />
                  <line x1="30" y1="60" x2="345" y2="60" stroke="var(--color-outline-subtle)" />
                  <line x1="30" y1="100" x2="345" y2="100" stroke="var(--color-outline-subtle)" />
                  <line x1="30" y1="132" x2="345" y2="132" stroke="var(--color-outline)" />
                  <path
                    d="M35 28 Q120 105, 340 124"
                    stroke="var(--color-muted)"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    fill="none"
                  />
                  <path
                    d="M35 28 L90 50 L115 26 L185 46 L215 24 L290 38 L340 22"
                    stroke="var(--color-primary)"
                    strokeWidth="2.5"
                    fill="none"
                  />
                  <text x="35" y="146" fill="var(--color-on-surface-variant)" fontSize="10" fontFamily="IBM Plex Mono">
                    1d
                  </text>
                  <text x="110" y="146" fill="var(--color-on-surface-variant)" fontSize="10" fontFamily="IBM Plex Mono">
                    3d
                  </text>
                  <text x="185" y="146" fill="var(--color-on-surface-variant)" fontSize="10" fontFamily="IBM Plex Mono">
                    7d
                  </text>
                  <text x="260" y="146" fill="var(--color-on-surface-variant)" fontSize="10" fontFamily="IBM Plex Mono">
                    14d
                  </text>
                  <text x="325" y="146" fill="var(--color-on-surface-variant)" fontSize="10" fontFamily="IBM Plex Mono">
                    30d
                  </text>
                </svg>
              </div>

              {/* Sample interactive self-check */}
              <div className="p-3.5 rounded-md bg-surface border border-outline-subtle flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[11px] uppercase tracking-wider text-primary">
                    Quick Self-Check (Preview)
                  </span>
                </div>
                <p className="font-body text-[13px] font-medium text-on-surface">
                  Why does AdaptIQ sequence foundational topics before production-critical modules?
                </p>
                {[
                  {
                    id: "a",
                    text: "To satisfy prerequisite dependencies before advanced application.",
                    correct: true,
                  },
                  {
                    id: "b",
                    text: "To ignore daily study capacity constraints.",
                    correct: false,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedOption(opt)}
                    className={`text-left p-2.5 rounded border text-[12px] transition-colors ${
                      selectedOption?.id === opt.id
                        ? opt.correct
                          ? "border-success bg-success-container/30 text-on-success-container"
                          : "border-danger bg-danger-container/30 text-on-danger-container"
                        : "border-outline bg-surface-card text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Revision Centre Grid */}
          <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[17px] font-semibold text-on-surface">
                  Revision Centre ({revisionItems.length})
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Scheduled revision activities from your active training plan.
                </p>
              </div>
              <StatusBadge tone="primary" mono>
                {revisionItems.length} revision task(s)
              </StatusBadge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {revisionItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-md bg-surface border border-outline flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-secondary">
                        {item.sessions?.[0]?.scheduled_date || "Deferred"}
                      </span>
                      <span className="text-on-surface-variant">
                        {item.estimated_hours}h
                      </span>
                    </div>
                    <p className="font-title text-[14px] font-semibold text-on-surface">
                      {item.title}
                    </p>
                    <p className="font-body text-[12px] text-on-surface-variant">
                      {item.revision_activity}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={
                      savingItemId === item.id ||
                      progressLoading ||
                      progressByItem.get(item.id)?.status === "completed"
                    }
                    onClick={() => handleAttemptProgressUpdate(item)}
                    className="w-full px-3 py-1.5 rounded bg-primary text-on-primary font-label text-[12px] font-semibold hover:opacity-90 disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                  >
                    {savingItemId === item.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={13} />
                    )}
                    <span>
                      {progressByItem.get(item.id)?.status === "completed"
                        ? "Completed"
                        : "Mark Completed"}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
