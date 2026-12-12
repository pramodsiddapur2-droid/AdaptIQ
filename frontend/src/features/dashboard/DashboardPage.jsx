import { useMemo, useState } from "react";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  FileText,
  Filter,
  Flame,
  Info,
  Loader2,
  Network,
  Play,
  Repeat,
  Route,
  Sparkles,
  Zap,
} from "lucide-react";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";
import { adaptPlanSchedule } from "../../services/api.js";

export default function DashboardPage({ onPlanTopic }) {
  const {
    materials,
    topics,
    knowledgeGraph,
    activePlan,
    setActivePlan,
    planProgress,
    progressLoading,
    progressError,
    refreshPlanProgress,
    backendStatus,
    setActivePage,
    notify,
  } = useWorkspace();

  const [adaptingHours, setAdaptingHours] = useState(null);

  const totalPlanHours = useMemo(() => {
    if (!activePlan?.items) return 0;
    return activePlan.items.reduce((sum, item) => sum + item.estimated_hours, 0);
  }, [activePlan]);

  const scheduledHours = useMemo(() => {
    if (!activePlan?.items) return 0;
    return activePlan.items.reduce(
      (sum, item) =>
        sum +
        (item.sessions || []).reduce(
          (sSum, session) => sSum + session.scheduled_hours,
          0
        ),
      0
    );
  }, [activePlan]);

  const foundationalCount = topics.filter((t) => t.is_foundational).length;
  const criticalCount = topics.filter((t) => t.is_production_critical).length;
  const nextWorkspaceStep = activePlan
    ? "Continue scheduled learning"
    : topics.length > 0
      ? "Generate a learning plan"
      : materials.length > 0
        ? "Identify topics"
        : "Upload your first document";

  const topTopic = useMemo(() => {
    if (topics.length === 0) return null;
    return topics.reduce((best, cur) =>
      cur.importance_score > best.importance_score ? cur : best
    );
  }, [topics]);

  const topPlanItem = useMemo(() => {
    if (!activePlan?.items?.length) return null;
    return activePlan.items.reduce((best, cur) =>
      cur.priority_score > best.priority_score ? cur : best
    );
  }, [activePlan]);

  async function handleQuickPaceSelect(hours) {
    if (!activePlan) {
      setActivePage("roadmap");
      return;
    }
    setAdaptingHours(hours);
    try {
      const updated = await adaptPlanSchedule(activePlan.id, {
        available_hours_per_day: hours,
      });
      setActivePlan(updated);
      notify({
        type: "success",
        title: `Adapted to ${hours} hrs/day`,
        message: updated.schedule_message,
      });
    } catch (error) {
      notify({
        type: "error",
        title: "Could not adapt to selected pace",
        message: error.message,
      });
    } finally {
      setAdaptingHours(null);
    }
  }

  const roadmapPreviewItems = useMemo(() => {
    if (activePlan?.items?.length) {
      return activePlan.items.slice(0, 6);
    }
    return [];
  }, [activePlan]);

  return (
    <div className="flex flex-col gap-6">
      {/* TOP HERO SECTION */}
      <section className="hero-ambient bg-surface-card border border-outline rounded-lg p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="flex flex-col gap-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-surface-elevated border border-outline">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="font-label text-[11px] font-semibold text-on-surface">
              Rule-based learning engine
            </span>
            <span className="text-outline">|</span>
            <span className="font-body text-[12px] text-on-surface-variant">
              Deterministic extraction, graph ordering &amp; adaptive scheduling
            </span>
          </div>

          <h1 className="font-display text-[28px] md:text-[36px] font-bold leading-tight tracking-tight text-on-surface">
            Build a learning path from your own material.
          </h1>

          <p className="font-body text-[14px] text-on-surface-variant leading-relaxed">
            Turn technical PDFs and DOCX files into identified topics, prerequisite links, and a learning schedule shaped around your available study hours.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setActivePage("roadmap")}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 transition-opacity"
            >
              <Route size={16} aria-hidden="true" />
              <span>
                {activePlan ? "Explore My Learning Path" : "Generate Learning Path"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePage("graph")}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-surface-elevated text-on-surface border border-outline font-label text-[13px] font-medium hover:border-primary transition-colors"
            >
              <Network size={16} className="text-secondary" aria-hidden="true" />
              <span>View Knowledge Graph</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePage("library")}
              className="inline-flex items-center justify-center gap-2 px-2 py-2 rounded text-on-surface-variant font-label text-[13px] font-medium hover:text-primary hover:underline underline-offset-4 transition-colors"
            >
              <FileText size={16} aria-hidden="true" />
              <span>Upload Documents</span>
            </button>
          </div>
        </div>

        {/* Compact Pipeline Summary */}
        <div className="bg-surface-elevated border border-outline rounded-md p-4 lg:w-[340px] shrink-0 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Learning workspace
            </span>
            <span className="font-mono text-[11px] text-success tabular-nums">
              {backendStatus === "online"
                ? "API connected"
                : backendStatus === "offline"
                  ? "API offline"
                  : "Checking API"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[13px] font-medium text-on-surface tabular-nums">
                {materials.length}{" "}
                {materials.length === 1 ? "document" : "documents"}
              </p>
              <p className="font-body text-[12px] text-on-surface-variant">
                PDF &amp; DOCX
              </p>
            </div>
            <ArrowRight size={18} className="text-secondary" aria-hidden="true" />
            <div className="text-right">
              <p className="font-mono text-[13px] font-medium text-secondary tabular-nums">
                {topics.length} {topics.length === 1 ? "topic" : "topics"}
              </p>
              <p className="font-body text-[12px] text-on-surface-variant">
                {knowledgeGraph.edges.length}{" "}
                {knowledgeGraph.edges.length === 1
                  ? "prerequisite link"
                  : "prerequisite links"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-outline-subtle pt-2">
            <span className="w-2 h-2 rounded-full bg-secondary shrink-0" />
            <span className="font-label text-[11px] font-semibold text-on-surface-variant">
              Next step
            </span>
            <span className="font-body text-[12px] text-on-surface truncate">
              {nextWorkspaceStep}
            </span>
          </div>
        </div>
      </section>

      {/* 5 METRIC CARDS */}
      <section
        aria-label="Knowledge processing metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-stretch"
      >
        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Documents Uploaded
            </h2>
            <FileText size={16} className="text-secondary" />
          </header>
          <div>
            <p className="font-display text-[30px] font-bold text-on-surface tabular-nums">
              {materials.length}
            </p>
            <p className="font-body text-[12px] text-on-surface-variant">
              {materials.filter((m) => m.extraction_status === "completed").length}{" "}
              extracted
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Identified Topics
            </h2>
            <Filter size={16} className="text-success" />
          </header>
          <div>
            <p className="font-display text-[30px] font-bold text-on-surface tabular-nums">
              {topics.length}
            </p>
            <p className="font-body text-[12px] text-on-surface-variant">
              {foundationalCount} foundational · {criticalCount} critical
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Prerequisite Edges
            </h2>
            <Network size={16} className="text-secondary" />
          </header>
          <div>
            <p className="font-display text-[30px] font-bold text-on-surface tabular-nums">
              {knowledgeGraph.edges.length}
            </p>
            <p className="font-body text-[12px] text-on-surface-variant">
              Validated DAG dependencies
            </p>
          </div>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Learning Progress
            </h2>
            <CheckCircle2 size={16} className="text-success" />
          </header>
          <div>
            <p className="font-display text-[30px] font-bold text-on-surface tabular-nums">
              {!activePlan
                ? "—"
                : progressLoading
                  ? "…"
                  : progressError || !planProgress
                    ? "—"
                    : `${planProgress.completion_percentage}%`}
            </p>
            <p className="font-body text-[12px] text-on-surface-variant">
              {activePlan
                ? progressLoading
                  ? "Loading progress"
                  : progressError || !planProgress
                    ? "Progress unavailable"
                    : `${planProgress.completed_items} / ${planProgress.total_items} activities completed`
                : "No active plan"}
            </p>
          </div>
        </article>

        <article className="bg-surface-elevated border border-primary rounded-md p-4 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-primary-container">
              Scheduled Pace
            </h2>
            <Zap size={16} className="text-on-primary-container" />
          </header>
          <div>
            <p className="font-display text-[30px] font-bold text-on-surface tabular-nums">
              {activePlan ? activePlan.available_hours_per_day : "—"}{" "}
              {activePlan && (
                <span className="text-[15px] font-semibold text-on-primary-container">
                  h/day
                </span>
              )}
            </p>
            <p className="font-body text-[12px] text-on-surface-variant">
              {activePlan
                ? `${scheduledHours.toFixed(1)}h scheduled`
                : "Generate plan to schedule"}
            </p>
          </div>
        </article>
      </section>

      {/* MAIN 12-COL CONTENT + RIGHT INSIGHTS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 flex flex-col gap-6">
          {/* TIME OPTIMIZATION */}
          <section className="bg-surface-card border border-outline rounded-lg p-5 lg:p-6 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="font-headline text-[20px] font-semibold text-on-surface">
                  Your time. Your learning strategy.
                </h2>
                <p className="font-body text-[13px] text-on-surface-variant">
                  {activePlan
                    ? "Switch daily availability to adapt your active schedule in real time."
                    : "Constraint-based scheduling adapts foundational & critical topics to your daily hours."}
                </p>
              </div>
              <StatusBadge tone="primary" mono>
                {activePlan
                  ? `Active: ${activePlan.available_hours_per_day}h/day`
                  : "No Active Plan"}
              </StatusBadge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { hours: 1, title: "1.0 hr / day", desc: "Steady pace (7 hrs/wk)" },
                { hours: 1.5, title: "1.5 hrs / day", desc: "Balanced onboarding (10.5 hrs/wk)" },
                { hours: 2.5, title: "2.5 hrs / day", desc: "Accelerated track (17.5 hrs/wk)" },
              ].map((preset) => {
                const isSelected =
                  activePlan &&
                  Math.abs(activePlan.available_hours_per_day - preset.hours) < 0.05;
                const busy = adaptingHours === preset.hours;
                return (
                  <button
                    key={preset.hours}
                    type="button"
                    disabled={adaptingHours !== null}
                    onClick={() => handleQuickPaceSelect(preset.hours)}
                    className={`text-left p-4 rounded-md border flex flex-col gap-1 transition-colors ${
                      isSelected
                        ? "bg-surface-elevated border-primary"
                        : "bg-surface border-outline hover:border-secondary"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[15px] font-semibold text-on-surface tabular-nums">
                        {preset.title}
                      </span>
                      {busy ? (
                        <Loader2 size={14} className="animate-spin text-primary" />
                      ) : isSelected ? (
                        <StatusBadge tone="primary">Selected</StatusBadge>
                      ) : (
                        <span className="font-label text-[11px] text-on-surface-variant">
                          {activePlan ? "Adapt" : "Configure"}
                        </span>
                      )}
                    </div>
                    <span className="font-body text-[12px] text-on-surface-variant">
                      {preset.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="bg-surface border border-outline-subtle rounded-md p-4 flex flex-col gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="flex flex-col gap-0.5 border-t-2 border-success pt-2">
                  <span className="font-mono text-[11px] text-success">
                    STAGE 1
                  </span>
                  <span className="font-label text-[12px] font-medium text-on-surface">
                    Documents
                  </span>
                  <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                    {materials.length} {materials.length === 1 ? "file" : "files"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 border-t-2 border-primary pt-2">
                  <span className="font-mono text-[11px] text-on-primary-container">
                    STAGE 2
                  </span>
                  <span className="font-label text-[12px] font-medium text-on-surface">
                    Topic Graph
                  </span>
                  <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                    {topics.length} {topics.length === 1 ? "topic" : "topics"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 border-t-2 border-secondary pt-2">
                  <span className="font-mono text-[11px] text-secondary">
                    STAGE 3
                  </span>
                  <span className="font-label text-[12px] font-medium text-on-surface">
                    Scheduled Work
                  </span>
                  <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                    {activePlan ? `${scheduledHours.toFixed(1)} hrs` : "No active plan"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 border-t-2 border-warning pt-2">
                  <span className="font-mono text-[11px] text-warning">
                    DEFERRED
                  </span>
                  <span className="font-label text-[12px] font-medium text-on-surface">
                    Optional Queue
                  </span>
                  <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                    {activePlan?.deferred_topics?.length || 0}{" "}
                    {(activePlan?.deferred_topics?.length || 0) === 1
                      ? "topic"
                      : "topics"}
                  </span>
                </div>
              </div>

              {activePlan && totalPlanHours > 0 && (
                <div
                  className="relative w-full h-2 rounded-full bg-surface-elevated overflow-hidden"
                  role="progressbar"
                  aria-label="Scheduled learning hours"
                  aria-valuemin={0}
                  aria-valuemax={totalPlanHours}
                  aria-valuenow={Math.min(scheduledHours, totalPlanHours)}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (scheduledHours / totalPlanHours) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </div>
          </section>

          {/* ROADMAP PREVIEW */}
          <section className="bg-surface-card border border-outline rounded-lg p-5 lg:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-[20px] font-semibold text-on-surface">
                  Your personalized learning journey
                </h2>
                <p className="font-body text-[13px] text-on-surface-variant">
                  {activePlan
                    ? `Ordered activities for "${activePlan.learner_goal}".`
                    : "Generate a training plan to view prerequisite-ordered activities."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePage("roadmap")}
                className="font-label text-[12px] font-medium text-secondary hover:underline shrink-0"
              >
                Full roadmap →
              </button>
            </div>

            {roadmapPreviewItems.length > 0 ? (
              <div className="flex flex-col gap-2">
                {roadmapPreviewItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-md border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      idx === 0
                        ? "bg-surface-elevated border-primary"
                        : "bg-surface border-outline-subtle"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0 font-mono text-[11px] font-semibold">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-title text-[13px] font-semibold text-on-surface truncate">
                            {item.title}
                          </span>
                          <StatusBadge
                            tone={
                              item.activity_type === "learning"
                                ? "primary"
                                : item.activity_type === "practice"
                                  ? "secondary"
                                  : "success"
                            }
                          >
                            {item.activity_type}
                          </StatusBadge>
                        </div>
                        <p className="font-body text-[12px] text-on-surface-variant truncate">
                          {item.learning_objective}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 font-mono text-[12px] text-on-surface-variant tabular-nums">
                      <span>{item.estimated_hours} hrs</span>
                      <span className="text-secondary">
                        P {Math.round(item.priority_score * 100)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-md bg-surface border border-outline-subtle text-center flex flex-col items-center gap-2">
                <p className="font-body text-[13px] text-on-surface-variant">
                  {topics.length > 0
                    ? "Topics are ready! Generate your first personalized plan in Learning Roadmap."
                    : "Start by uploading a PDF/DOCX document and identifying its topics."}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setActivePage(topics.length > 0 ? "roadmap" : "library")
                  }
                  className="px-4 py-1.5 rounded bg-primary text-on-primary font-label text-[12px] font-semibold hover:opacity-90"
                >
                  {topics.length > 0 ? "Create Learning Plan" : "Go to Document Library"}
                </button>
              </div>
            )}
          </section>

          {/* INTELLIGENCE BRIEF */}
          <section className="bg-surface-card border border-outline rounded-lg p-5 lg:p-6 flex flex-col gap-4">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit size={19} className="text-secondary" />
                <h2 className="font-headline text-[17px] font-semibold text-on-surface">
                  Your learning focus
                </h2>
              </div>
              {topTopic?.is_production_critical && (
                <StatusBadge tone="danger">Production-Critical</StatusBadge>
              )}
            </header>

            {topPlanItem || topTopic ? (
              <>
                <div className="flex flex-col gap-1">
                  <h3 className="font-title text-[15px] font-semibold text-on-surface">
                    Highest-priority focus:{" "}
                    {topPlanItem ? topPlanItem.title : topTopic.name}
                  </h3>
                  <p className="font-body text-[13px] text-on-surface-variant">
                    {topPlanItem
                      ? topPlanItem.priority_rationale
                      : topTopic.rationale}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-md bg-surface border border-outline-subtle">
                  <div>
                    <p className="font-label text-[11px] text-on-surface-variant">
                      Topic / Item
                    </p>
                    <p className="font-title text-[13px] font-semibold text-on-surface truncate">
                      {topPlanItem ? topPlanItem.title : topTopic.name}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-on-surface-variant">
                      {topPlanItem ? "Est. Duration" : "Difficulty"}
                    </p>
                    <p className="font-mono text-[13px] text-secondary tabular-nums">
                      {topPlanItem
                        ? `${topPlanItem.estimated_hours} hrs`
                        : topTopic.difficulty_level}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-on-surface-variant">
                      Score
                    </p>
                    <p className="font-mono text-[13px] text-warning tabular-nums">
                      {topPlanItem
                        ? `${Math.round(topPlanItem.priority_score * 100)} / 100`
                        : `${Math.round(topTopic.importance_score * 100)} / 100`}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-on-surface-variant">
                      Engine
                    </p>
                    <p className="font-mono text-[13px] text-success">
                      rule_based
                    </p>
                  </div>
                </div>

                <footer className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActivePage("graph")}
                    className="px-3.5 py-2 rounded bg-surface-elevated border border-outline text-[12px] font-label font-medium text-on-surface hover:border-primary"
                  >
                    Inspect Dependencies
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (topTopic && onPlanTopic) {
                        onPlanTopic(`Learn ${topTopic.name}`);
                      }
                      setActivePage("roadmap");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-[12px] font-semibold hover:opacity-90"
                  >
                    <Play size={13} fill="currentColor" />
                    <span>Open Roadmap</span>
                  </button>
                </footer>
              </>
            ) : (
              <p className="font-body text-[13px] text-on-surface-variant">
                Identify topics from an uploaded PDF or DOCX document to generate prioritized learning recommendations.
              </p>
            )}
          </section>
        </div>

        {/* RIGHT 4 COLS: INSIGHTS PANEL */}
        <aside className="xl:col-span-4 flex flex-col gap-5">
          <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[17px] font-semibold text-on-surface">
                Workspace Telemetry
              </h2>
              <span className="font-mono text-[11px] text-on-surface-variant">
                {backendStatus === "online"
                  ? "API connected"
                  : backendStatus === "offline"
                    ? "API offline"
                    : "Checking API"}
              </span>
            </div>

            <div className="p-3.5 rounded-md bg-surface border border-outline-subtle flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-[12px] text-on-surface-variant">
                  Learning Progress
                </span>
                <StatusBadge
                  tone={
                    progressError
                      ? "danger"
                      : progressLoading
                        ? "neutral"
                        : activePlan && planProgress
                          ? "success"
                          : activePlan
                            ? "warning"
                            : "neutral"
                  }
                  mono
                >
                  {progressLoading
                    ? "Loading"
                    : progressError
                      ? "Unavailable"
                      : activePlan && planProgress
                        ? `${planProgress.completion_percentage}% complete`
                        : activePlan
                          ? "Progress unavailable"
                          : "No active plan"}
                </StatusBadge>
              </div>
              <p className="font-body text-[12px] text-on-surface-variant leading-relaxed">
                {progressError ||
                  (activePlan && planProgress
                    ? `${planProgress.completed_items} of ${planProgress.total_items} activities completed; progress is stored in SQLite.`
                    : activePlan
                      ? "Progress totals are unavailable. Retry the request to load saved activity data."
                      : "Generate a learning plan to start tracking activity progress.")}
              </p>
              {progressError && activePlan && (
                <button
                  type="button"
                  onClick={() => refreshPlanProgress(activePlan.id)}
                  className="self-start font-label text-[11px] text-secondary hover:underline"
                >
                  Retry progress
                </button>
              )}
            </div>

            <div className="divide-y divide-outline-subtle">
              <div className="py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Flame size={17} className="text-warning" />
                  <div>
                    <p className="font-label text-[13px] font-medium text-on-surface">
                      Foundational Topics
                    </p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Core prerequisites prioritized first
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[14px] text-on-surface tabular-nums">
                  {foundationalCount} / {topics.length}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Info size={17} className="text-danger" />
                  <div>
                    <p className="font-label text-[13px] font-medium text-on-surface">
                      Production-Critical
                    </p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      Protected from silent deferral
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[14px] text-danger tabular-nums">
                  {criticalCount}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Repeat size={17} className="text-secondary" />
                  <div>
                    <p className="font-label text-[13px] font-medium text-on-surface">
                      Revision Activities
                    </p>
                    <p className="font-body text-[11px] text-on-surface-variant">
                      In active training plan
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage("revision")}
                  className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-mono text-[11px] tabular-nums hover:opacity-90"
                >
                  {activePlan
                    ? activePlan.items.filter((i) => i.activity_type === "revision")
                        .length
                    : 0}{" "}
                  queued
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActivePage("schedule")}
              className="w-full text-center px-4 py-2 rounded bg-surface-elevated border border-outline font-label text-[13px] font-medium text-on-surface hover:border-primary transition-colors"
            >
              Open Adaptive Schedule
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
