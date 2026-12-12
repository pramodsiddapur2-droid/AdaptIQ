import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  BrainCircuit,
  Calendar,
  Check,
  Clock,
  Layers,
  Loader2,
  Plus,
  Route,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import EmptyState from "../../components/EmptyState.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";
import { createTrainingPlan } from "../../services/api.js";

const ACTIVITY_META = {
  learning: {
    label: "Learning",
    tone: "primary",
    icon: BookOpen,
  },
  practice: {
    label: "Practice",
    tone: "secondary",
    icon: Wrench,
  },
  revision: {
    label: "Revision",
    tone: "success",
    icon: Sparkles,
  },
};

export default function LearningRoadmapPage({ prefilledGoal = "" }) {
  const {
    topics,
    activePlan,
    setActivePlan,
    planHistory,
    loadPlan,
    planLoading,
    globalSearch,
    setActivePage,
    notify,
  } = useWorkspace();

  const [learnerGoal, setLearnerGoal] = useState(
    prefilledGoal || "Learn REST API Design"
  );
  const [skillLevel, setSkillLevel] = useState("beginner");
  const [hoursPerDay, setHoursPerDay] = useState("1.5");
  const [durationDays, setDurationDays] = useState("28");
  const [startDate, setStartDate] = useState("");
  const [existingKnowledge, setExistingKnowledge] = useState([]);
  const [customKnown, setCustomKnown] = useState("");

  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (prefilledGoal) {
      setLearnerGoal(prefilledGoal);
    }
  }, [prefilledGoal]);

  const topicNameById = useMemo(
    () => new Map(topics.map((t) => [t.id, t.name])),
    [topics]
  );

  const itemTitleById = useMemo(() => {
    if (!activePlan?.items) return new Map();
    return new Map(activePlan.items.map((item) => [item.id, item.title]));
  }, [activePlan]);

  function toggleKnownTopic(topicName) {
    setExistingKnowledge((prev) =>
      prev.includes(topicName)
        ? prev.filter((item) => item !== topicName)
        : [...prev, topicName]
    );
  }

  function addCustomKnown() {
    const trimmed = customKnown.trim();
    if (!trimmed) return;
    if (!existingKnowledge.includes(trimmed)) {
      setExistingKnowledge((prev) => [...prev, trimmed]);
    }
    setCustomKnown("");
  }

  async function handleGeneratePlan(event) {
    event.preventDefault();
    setFormError("");

    const trimmedGoal = learnerGoal.trim();
    if (!trimmedGoal) {
      setFormError("Please enter a learning goal.");
      return;
    }

    const parsedHours = Number(hoursPerDay);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
      setFormError("Available hours per day must be between 0.1 and 24.");
      return;
    }

    const parsedDays = Number(durationDays);
    if (
      !Number.isInteger(parsedDays) ||
      parsedDays < 1 ||
      parsedDays > 365
    ) {
      setFormError("Target duration must be a whole number between 1 and 365 days.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        learner_goal: trimmedGoal,
        learner_skill_level: skillLevel,
        available_hours_per_day: parsedHours,
        target_duration_days: parsedDays,
        existing_knowledge: existingKnowledge,
      };
      if (startDate) {
        payload.start_date = startDate;
      }

      const created = await createTrainingPlan(payload);
      setActivePlan(created);
      notify({
        type: "success",
        title: "Learning plan generated",
        message: `Scheduled ${created.items.filter((i) => i.sessions?.length > 0).length} activities across ${created.target_duration_days} days.`,
      });
    } catch (error) {
      const msg = error.message || "Could not generate learning plan.";
      setFormError(msg);
      notify({
        type: "error",
        title: "Plan generation failed",
        message: msg,
      });
    } finally {
      setSubmitting(false);
    }
  }

  const parsedCapacity = useMemo(() => {
    const h = Number(hoursPerDay);
    const d = Number(durationDays);
    if (!Number.isFinite(h) || !Number.isFinite(d) || h <= 0 || d <= 0) {
      return 0;
    }
    return +(h * d).toFixed(1);
  }, [hoursPerDay, durationDays]);

  const filteredItems = useMemo(() => {
    if (!activePlan?.items) return [];
    const term = globalSearch.trim().toLowerCase();
    if (!term) return activePlan.items;
    return activePlan.items.filter(
      (item) =>
        item.title.toLowerCase().includes(term) ||
        item.learning_objective.toLowerCase().includes(term) ||
        item.activity_type.toLowerCase().includes(term)
    );
  }, [activePlan, globalSearch]);

  // Group items by topic_id while preserving backend order_index
  const groupedTopics = useMemo(() => {
    const groups = [];
    const byKey = new Map();
    for (const item of filteredItems) {
      const key = item.topic_id || `item:${item.id}`;
      if (!byKey.has(key)) {
        const entry = {
          key,
          topicId: item.topic_id,
          topicName:
            (item.topic_id && topicNameById.get(item.topic_id)) ||
            item.title.replace(/^(Learn|Practice|Revise):\s*/i, ""),
          priorityScore: item.priority_score,
          priorityRationale: item.priority_rationale,
          items: [],
        };
        byKey.set(key, entry);
        groups.push(entry);
      }
      byKey.get(key).items.push(item);
    }
    return groups;
  }, [filteredItems, topicNameById]);

  const topPriorityItem = useMemo(() => {
    if (!activePlan?.items?.length) return null;
    return activePlan.items.reduce((best, cur) =>
      cur.priority_score > best.priority_score ? cur : best
    );
  }, [activePlan]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            Your learning path. Built around your reality.
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Deterministic prerequisite ordering and priority weighting tailored to your goal, skill level, and daily hours.
          </p>
        </div>

        {planHistory.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="plan-switcher"
              className="font-label text-[12px] text-on-surface-variant"
            >
              Saved plans:
            </label>
            <select
              id="plan-switcher"
              value={activePlan?.id || ""}
              onChange={(e) => loadPlan(e.target.value)}
              className="rounded bg-surface-card border border-outline px-2.5 py-1.5 text-[12px] text-on-surface focus:border-primary focus:ring-0 max-w-[240px]"
            >
              {planHistory.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.learner_goal} ({p.available_hours_per_day}h/d)
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Plan Configuration Panel */}
      <form
        onSubmit={handleGeneratePlan}
        className="bg-surface-card border border-outline rounded-lg p-5 lg:p-6 flex flex-col gap-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-subtle pb-3">
          <div>
            <h2 className="font-headline text-[16px] font-semibold text-on-surface">
              Plan &amp; Prior Knowledge Constraints
            </h2>
            <p className="font-body text-[12px] text-on-surface-variant">
              Maps to <code className="font-mono text-secondary">POST /api/v1/plans</code>
            </p>
          </div>
          <span className="font-mono text-[12px] text-secondary tabular-nums">
            Total Budget: {parsedCapacity} hrs ({durationDays || 0} days ×{" "}
            {hoursPerDay || 0} hrs/day)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2 flex flex-col gap-1.5">
            <label
              htmlFor="learner-goal"
              className="font-label text-[12px] font-medium text-on-surface-variant"
            >
              Learning goal *
            </label>
            <input
              id="learner-goal"
              type="text"
              value={learnerGoal}
              onChange={(e) => setLearnerGoal(e.target.value)}
              placeholder="e.g. Learn REST API Design"
              className="rounded bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="skill-level"
              className="font-label text-[12px] font-medium text-on-surface-variant"
            >
              Skill level
            </label>
            <select
              id="skill-level"
              value={skillLevel}
              onChange={(e) => setSkillLevel(e.target.value)}
              className="rounded bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface focus:border-primary focus:ring-0"
            >
              <option value="beginner">Beginner (1.25x pace)</option>
              <option value="intermediate">Intermediate (1.0x pace)</option>
              <option value="advanced">Advanced (0.8x pace)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="hours-per-day"
              className="font-label text-[12px] font-medium text-on-surface-variant"
            >
              Hours / day *
            </label>
            <input
              id="hours-per-day"
              type="number"
              min="0.25"
              max="24"
              step="0.25"
              value={hoursPerDay}
              onChange={(e) => setHoursPerDay(e.target.value)}
              className="rounded bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface font-mono focus:border-primary focus:ring-0"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="duration-days"
              className="font-label text-[12px] font-medium text-on-surface-variant"
            >
              Duration (days) *
            </label>
            <input
              id="duration-days"
              type="number"
              min="1"
              max="365"
              step="1"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="rounded bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface font-mono focus:border-primary focus:ring-0"
              required
            />
          </div>
        </div>

        {/* Optional Start Date + Existing Knowledge */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-1">
          <div className="lg:col-span-3 flex flex-col gap-1.5">
            <label
              htmlFor="start-date"
              className="font-label text-[12px] font-medium text-on-surface-variant"
            >
              Start date (optional)
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded bg-surface border border-outline px-3 py-2 text-[13px] text-on-surface font-mono focus:border-primary focus:ring-0"
            />
          </div>

          <div className="lg:col-span-9 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-[12px] font-medium text-on-surface-variant">
                Existing knowledge (skipped in generated plan):
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customKnown}
                  onChange={(e) => setCustomKnown(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomKnown();
                    }
                  }}
                  placeholder="Add known topic..."
                  className="rounded bg-surface border border-outline px-2.5 py-1 text-[12px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
                />
                <button
                  type="button"
                  onClick={addCustomKnown}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface-elevated border border-outline text-[12px] text-on-surface hover:border-primary"
                >
                  <Plus size={13} /> Add
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {topics.map((t) => {
                const selected = existingKnowledge.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleKnownTopic(t.name)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-label font-medium transition-colors ${
                      selected
                        ? "bg-success-container text-on-success-container border-success/40"
                        : "bg-surface text-on-surface-variant border-outline hover:text-on-surface"
                    }`}
                  >
                    {selected && <Check size={11} />}
                    <span>{t.name}</span>
                  </button>
                );
              })}
              {existingKnowledge
                .filter((name) => !topics.some((t) => t.name === name))
                .map((custom) => (
                  <button
                    key={custom}
                    type="button"
                    onClick={() => toggleKnownTopic(custom)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border bg-success-container text-on-success-container border-success/40 text-[11px] font-label font-medium"
                  >
                    <span>{custom}</span>
                    <X size={11} />
                  </button>
                ))}
              {topics.length === 0 && existingKnowledge.length === 0 && (
                <span className="font-body text-[12px] text-on-surface-variant">
                  Identify topics from uploaded documents first to see clickable topic chips.
                </span>
              )}
            </div>
          </div>
        </div>

        {formError && (
          <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[13px] text-on-danger-container flex items-start gap-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="font-body text-[12px] text-on-surface-variant">
            {topics.length === 0 ? (
              <span className="text-warning">
                Note: At least one document must have identified topics before generating a plan.
              </span>
            ) : (
              <span>
                {topics.length} identified topic(s) available in workspace.
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {submitting ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Route size={15} />
            )}
            <span>
              {submitting ? "Generating Plan..." : "Generate Personalized Learning Plan"}
            </span>
          </button>
        </div>
      </form>

      {/* Active Plan Display */}
      {planLoading ? (
        <div className="bg-surface-card border border-outline rounded-lg p-10 flex items-center justify-center gap-2 text-on-surface-variant text-[13px]">
          <Loader2 size={18} className="animate-spin text-primary" />
          <span>Loading learning plan...</span>
        </div>
      ) : !activePlan ? (
        <EmptyState
          icon={Route}
          title="No active learning plan yet"
          description="Configure your goal and daily study hours above, then click Generate Personalized Learning Plan to create your prerequisite-ordered roadmap."
          actionLabel={topics.length === 0 ? "Upload & Analyze Docs First" : undefined}
          onAction={topics.length === 0 ? () => setActivePage("library") : undefined}
        />
      ) : (
        <>
          {/* Plan Summary Bar */}
          <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-surface-card border border-outline rounded-md p-4">
              <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Goal
              </p>
              <p className="font-title text-[14px] font-semibold text-on-surface mt-1 line-clamp-2">
                {activePlan.learner_goal}
              </p>
            </div>
            <div className="bg-surface-card border border-outline rounded-md p-4">
              <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Daily Pace
              </p>
              <p className="font-mono text-[20px] font-semibold text-primary mt-1 tabular-nums">
                {activePlan.available_hours_per_day}h{" "}
                <span className="text-[12px] text-on-surface-variant">/ day</span>
              </p>
            </div>
            <div className="bg-surface-card border border-outline rounded-md p-4">
              <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Window
              </p>
              <p className="font-mono text-[13px] font-semibold text-on-surface mt-1">
                {activePlan.start_date} → {activePlan.end_date}
              </p>
              <p className="font-mono text-[11px] text-on-surface-variant">
                {activePlan.target_duration_days} days · {activePlan.learner_skill_level}
              </p>
            </div>
            <div className="bg-surface-card border border-outline rounded-md p-4">
              <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Total Activities
              </p>
              <p className="font-mono text-[20px] font-semibold text-secondary mt-1 tabular-nums">
                {activePlan.items.length}
              </p>
              <p className="font-mono text-[11px] text-on-surface-variant">
                {activePlan.items.reduce((s, i) => s + i.estimated_hours, 0).toFixed(1)} est. hrs
              </p>
            </div>
            <div className="bg-surface-card border border-outline rounded-md p-4 flex flex-col justify-between">
              <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                Schedule View
              </p>
              <button
                type="button"
                onClick={() => setActivePage("schedule")}
                className="mt-1 px-3 py-1.5 rounded bg-primary-container border border-primary/40 text-on-primary-container font-label text-[12px] font-semibold hover:opacity-90 text-left flex items-center justify-between"
              >
                <span>Adapt Schedule</span>
                <Calendar size={14} />
              </button>
            </div>
          </section>

          {/* Prioritization Rationale Callout */}
          {topPriorityItem && (
            <section className="p-4 rounded-md bg-surface-elevated border border-primary/60 flex items-start gap-3">
              <BrainCircuit
                size={20}
                className="text-secondary shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-title text-[14px] font-semibold text-on-surface">
                    Top Priority Activity: {topPriorityItem.title}
                  </h2>
                  <StatusBadge tone="primary" mono>
                    Priority {(topPriorityItem.priority_score * 100).toFixed(0)}/100
                  </StatusBadge>
                </div>
                <p className="font-body text-[13px] text-on-surface-variant">
                  {topPriorityItem.priority_rationale}
                </p>
              </div>
            </section>
          )}

          {/* Ordered Topic Stages */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {groupedTopics.map((group, idx) => {
              const totalHours = group.items.reduce(
                (sum, item) => sum + item.estimated_hours,
                0
              );
              const isDeferred = activePlan.deferred_topics?.includes(
                group.topicName
              );
              return (
                <div
                  key={group.key}
                  className={`bg-surface-card rounded-lg p-5 flex flex-col gap-3 border ${
                    isDeferred
                      ? "border-warning/50 opacity-85"
                      : idx === 0
                        ? "border-primary"
                        : "border-outline"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-outline-subtle pb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-secondary">
                        MODULE {String(idx + 1).padStart(2, "0")}
                      </span>
                      <h3 className="font-headline text-[16px] font-semibold text-on-surface truncate">
                        {group.topicName}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                        {totalHours.toFixed(2)} hrs
                      </span>
                      {isDeferred ? (
                        <StatusBadge tone="warning">Deferred</StatusBadge>
                      ) : (
                        <StatusBadge tone="primary" mono>
                          P {Math.round(group.priorityScore * 100)}
                        </StatusBadge>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {group.items.map((item) => {
                      const meta =
                        ACTIVITY_META[item.activity_type] ||
                        ACTIVITY_META.learning;
                      const Icon = meta.icon;
                      const prereqTitles = (item.prerequisite_item_ids || [])
                        .map((pid) => itemTitleById.get(pid) || pid)
                        .filter(Boolean);
                      const detailText =
                        item.activity_type === "practice"
                          ? item.practice_activity
                          : item.activity_type === "revision"
                            ? item.revision_activity
                            : item.learning_objective;

                      return (
                        <div
                          key={item.id}
                          className="p-3 rounded-md bg-surface border border-outline-subtle flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon size={14} className="text-primary shrink-0" />
                              <span className="font-title text-[13px] font-semibold text-on-surface truncate">
                                #{item.order_index + 1} · {item.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <StatusBadge tone={meta.tone}>
                                {meta.label}
                              </StatusBadge>
                              <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                                {item.estimated_hours}h
                              </span>
                            </div>
                          </div>

                          {detailText && (
                            <p className="font-body text-[12px] text-on-surface-variant leading-relaxed">
                              {detailText}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                            <span className="font-mono text-muted">
                              {prereqTitles.length > 0
                                ? `After: ${prereqTitles.join(", ")}`
                                : "No prerequisite activities"}
                            </span>
                            <span className="font-mono text-secondary">
                              {item.sessions?.length > 0
                                ? `${item.sessions.length} session(s) · ${item.sessions[0].scheduled_date}`
                                : "Unscheduled (deferred)"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Deferred Topics Section */}
          <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                  Deferred Topics Queue
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Lower-priority topics kept in the plan so increasing daily availability in My Schedule can schedule them.
                </p>
              </div>
              <StatusBadge
                tone={
                  activePlan.deferred_topics?.length > 0 ? "warning" : "success"
                }
                mono
              >
                {activePlan.deferred_topics?.length || 0} deferred
              </StatusBadge>
            </div>

            {activePlan.deferred_topics?.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {activePlan.deferred_topics.map((topicName) => (
                  <div
                    key={topicName}
                    className="p-3 rounded-md bg-surface border border-warning/30 flex items-center justify-between gap-2"
                  >
                    <span className="font-title text-[13px] font-semibold text-on-surface">
                      {topicName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActivePage("schedule")}
                      className="font-label text-[11px] text-secondary hover:underline shrink-0"
                    >
                      Adapt hrs →
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-body text-[13px] text-success">
                All matched topics fit within your current {activePlan.available_hours_per_day} hrs/day budget.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
