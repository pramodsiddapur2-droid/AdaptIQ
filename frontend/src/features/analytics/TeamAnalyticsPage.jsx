import { useMemo } from "react";
import { Info } from "lucide-react";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";

export default function TeamAnalyticsPage({ mode = "team" }) {
  const {
    materials,
    topics,
    knowledgeGraph,
    activePlan,
    planProgress,
    progressLoading,
    progressError,
    setActivePage,
  } = useWorkspace();

  const categoryBreakdown = useMemo(() => {
    const counts = new Map();
    for (const topic of topics) {
      counts.set(topic.category, (counts.get(topic.category) || 0) + 1);
    }
    const max = Math.max(...counts.values(), 1);
    return [...counts.entries()]
      .map(([category, count]) => ({
        category,
        count,
        pct: Math.round((count / max) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [topics]);

  const topTopicsForChart = useMemo(() => {
    return topics.slice(0, 6);
  }, [topics]);

  const criticalTopics = topics.filter((t) => t.is_production_critical);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            {mode === "analytics"
              ? "Knowledge & Plan Analytics"
              : "Understand how your workspace learns."}
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Live topic distribution, importance scoring, and plan effort telemetry from the AdaptIQ backend.
          </p>
        </div>
        <StatusBadge tone="warning" mono>
          Multi-User Team Telemetry: Preview
        </StatusBadge>
      </section>

      {/* Honest Scope Banner */}
      <section className="p-4 rounded-md bg-surface-card border border-outline flex items-start gap-3">
        <Info size={18} className="text-secondary shrink-0 mt-0.5" />
        <p className="font-body text-[13px] text-on-surface-variant">
          Counts and charts reflect this SQLite workspace ({materials.length} document(s), {topics.length} identified topic(s), {knowledgeGraph.edges.length} prerequisite edge(s)). Active-plan completion is also persisted; multi-engineer cohort comparisons remain preview-only.
        </p>
      </section>

      {/* Top Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Ingested Documents
          </span>
          <span className="font-display text-[32px] font-bold text-on-surface tabular-nums">
            {materials.length}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            Stored in SQLite
          </span>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Topic Coverage
          </span>
          <span className="font-display text-[32px] font-bold text-secondary tabular-nums">
            {topics.length}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            {knowledgeGraph.edges.length} prerequisite link(s)
          </span>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Avg Topic Importance
          </span>
          <span className="font-display text-[32px] font-bold text-success tabular-nums">
            {topics.length > 0
              ? `${Math.round(
                  (topics.reduce((s, t) => s + t.importance_score, 0) /
                    topics.length) *
                    100
                )}%`
              : "—"}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            Weighted rule-based score
          </span>
        </article>

        <article className="bg-surface-card border border-outline rounded-md p-4 flex flex-col gap-1">
          <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
            Production-Critical
          </span>
          <span className="font-display text-[32px] font-bold text-danger tabular-nums">
            {criticalTopics.length}
          </span>
          <span className="font-body text-[12px] text-on-surface-variant">
            High-priority operational topics
          </span>
        </article>
      </section>

      {/* Category Distribution + Importance Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-5 bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                Topics by Domain Category
              </h2>
              <p className="font-body text-[12px] text-on-surface-variant">
                Live breakdown from <code className="font-mono">/api/v1/topics</code>
              </p>
            </div>
            <StatusBadge tone="primary" mono>
              {categoryBreakdown.length} domains
            </StatusBadge>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="py-8 text-center flex flex-col items-center gap-2">
              <p className="font-body text-[13px] text-on-surface-variant">
                No topics identified yet.
              </p>
              <button
                type="button"
                onClick={() => setActivePage("library")}
                className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-[12px] font-semibold"
              >
                Upload &amp; Analyze Docs
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {categoryBreakdown.map((row) => (
                <div key={row.category}>
                  <div className="flex justify-between font-label text-[12px] mb-1">
                    <span className="text-on-surface capitalize">
                      {row.category}
                    </span>
                    <span className="font-mono text-secondary tabular-nums">
                      {row.count} topic(s)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 bg-surface-card border border-outline rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                Top Topic Importance Profile
              </h2>
              <p className="font-body text-[12px] text-on-surface-variant">
                Importance scores (0–100) across up to 6 top topics
              </p>
            </div>
            <span className="font-mono text-[12px] text-secondary tabular-nums">
              {activePlan
                ? `${activePlan.available_hours_per_day} hrs/day active`
                : "No active plan"}
            </span>
          </div>

          <div className="bg-surface border border-outline-subtle rounded-md p-4">
            {topTopicsForChart.length === 0 ? (
              <p className="font-body text-[13px] text-on-surface-variant py-12 text-center">
                Identify topics from documents to populate importance bars.
              </p>
            ) : (
              <svg
                viewBox="0 0 480 175"
                className="w-full h-44"
                aria-label="Topic importance scores chart"
              >
                <line x1="30" y1="20" x2="460" y2="20" stroke="var(--color-outline-subtle)" />
                <line x1="30" y1="60" x2="460" y2="60" stroke="var(--color-outline-subtle)" />
                <line x1="30" y1="100" x2="460" y2="100" stroke="var(--color-outline-subtle)" />
                <line x1="30" y1="140" x2="460" y2="140" stroke="var(--color-outline)" />
                {topTopicsForChart.map((topic, idx) => {
                  const barHeight = Math.max(8, topic.importance_score * 115);
                  const x = 48 + idx * 70;
                  const y = 140 - barHeight;
                  return (
                    <g key={topic.id}>
                      <rect
                        x={x}
                        y={y}
                        width="32"
                        height={barHeight}
                        rx="3"
                        fill="var(--color-primary-container)"
                        stroke={
                          topic.is_production_critical
                            ? "var(--color-danger)"
                            : "var(--color-primary)"
                        }
                      />
                      <text
                        x={x + 16}
                        y={y - 5}
                        textAnchor="middle"
                        fill="var(--color-secondary)"
                        fontSize="10"
                        fontFamily="Spline Sans Mono"
                      >
                        {Math.round(topic.importance_score * 100)}
                      </text>
                      <text
                        x={x + 16}
                        y="158"
                        textAnchor="middle"
                        fill="var(--color-on-surface-variant)"
                        fontSize="9"
                        fontFamily="Spline Sans Mono"
                      >
                        {topic.name.slice(0, 8)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                Highest Priority Topic
              </p>
              <p className="font-title text-[13px] font-semibold text-on-surface truncate">
                {topics[0]?.name || "—"}
              </p>
            </div>
            <div className="p-3 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                Active Plan Items
              </p>
              <p className="font-title text-[13px] font-semibold text-secondary">
                {activePlan ? `${activePlan.items.length} activities` : "None"}
              </p>
            </div>
            <div className="p-3 rounded bg-surface border border-outline-subtle">
              <p className="font-label text-[11px] text-on-surface-variant">
                Active Plan Progress
              </p>
              <p className="font-title text-[13px] font-semibold text-success">
                {progressError
                  ? "Unavailable"
                  : progressLoading
                    ? "Loading..."
                    : activePlan
                      ? `${planProgress?.completion_percentage ?? 0}% complete`
                      : "No active plan"}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
