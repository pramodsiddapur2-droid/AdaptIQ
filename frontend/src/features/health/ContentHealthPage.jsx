import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";
import { detectTopicPrerequisites } from "../../services/api.js";

export default function ContentHealthPage() {
  const {
    materials,
    topics,
    knowledgeGraph,
    refreshKnowledge,
    setActivePage,
    notify,
  } = useWorkspace();

  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [validating, setValidating] = useState(false);
  const [localDecisions, setLocalDecisions] = useState({});
  const [auditLog, setAuditLog] = useState([]);

  const unanalyzedMaterials = materials.filter(
    (m) => !topics.some((t) => t.source_material_ids?.includes(m.id))
  );
  const headingDerivedTopics = topics.filter((t) => t.category === "general");
  const lowerConfidenceTopics = topics.filter(
    (t) => t.confidence != null && t.confidence < 0.7
  );

  const reviewQueue = useMemo(() => {
    const flagged = topics.filter(
      (t) => t.category === "general" || (t.confidence != null && t.confidence < 0.7)
    );
    return flagged.length > 0 ? flagged : topics;
  }, [topics]);

  const activeTopic =
    reviewQueue.find((t) => t.id === selectedTopicId) || reviewQueue[0] || null;

  const materialNameById = useMemo(
    () => new Map(materials.map((m) => [m.id, m.filename])),
    [materials]
  );

  async function handleValidateGraph() {
    setValidating(true);
    try {
      const res = await detectTopicPrerequisites();
      await refreshKnowledge();
      setAuditLog((prev) => [
        {
          id: Date.now(),
          actor: "Prerequisite Validator (Backend)",
          action: `verified ${res.total} prerequisite edge(s) with zero cycles`,
          time: "Just now",
        },
        ...prev,
      ]);
      notify({
        type: "success",
        title: "Graph integrity verified",
        message: `${res.total} edge(s) validated without cycles.`,
      });
    } catch (error) {
      notify({
        type: "error",
        title: "Cycle detected",
        message: error.message,
      });
    } finally {
      setValidating(false);
    }
  }

  function handleLocalReview(statusLabel, tone) {
    if (!activeTopic) return;
    setLocalDecisions((prev) => ({
      ...prev,
      [activeTopic.id]: { label: statusLabel, tone },
    }));
    setAuditLog((prev) => [
      {
        id: Date.now(),
        actor: "Local review preview",
        action: `marked "${activeTopic.name}" as ${statusLabel}`,
        time: "Just now",
      },
      ...prev,
    ]);
    notify({
      type: "info",
      title: `Preview status: ${statusLabel}`,
      message:
        "Stored locally in session (expert review persistence API is not part of the current backend).",
    });
  }

  const currentDecision = activeTopic ? localDecisions[activeTopic.id] : null;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            Rule engine extracts. Experts validate.
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Inspect extraction health, heading-derived topics, and prerequisite graph consistency across your library.
          </p>
        </div>

        <button
          type="button"
          onClick={handleValidateGraph}
          disabled={validating}
          className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 disabled:opacity-60 shrink-0"
        >
          {validating ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <GitBranch size={15} />
          )}
          <span>Validate Prerequisite Graph</span>
        </button>
      </section>

      {/* Queue Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-md bg-surface-card border border-warning/50 flex items-center justify-between gap-3">
          <div>
            <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              Docs Without Topics
            </p>
            <p className="font-mono text-[22px] font-semibold text-on-surface tabular-nums mt-0.5">
              {unanalyzedMaterials.length}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActivePage("pipeline")}
            className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-[11px] font-semibold"
          >
            {unanalyzedMaterials.length > 0 ? "Analyze →" : "All Analyzed"}
          </button>
        </div>

        <div className="p-4 rounded-md bg-surface-card border border-outline flex items-center justify-between gap-3">
          <div>
            <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              Heading-Derived Topics
            </p>
            <p className="font-mono text-[22px] font-semibold text-on-surface tabular-nums mt-0.5">
              {headingDerivedTopics.length}
            </p>
          </div>
          <StatusBadge tone={headingDerivedTopics.length > 0 ? "warning" : "success"}>
            {headingDerivedTopics.length > 0 ? "Needs Review" : "Catalog Matched"}
          </StatusBadge>
        </div>

        <div className="p-4 rounded-md bg-surface-card border border-outline flex items-center justify-between gap-3">
          <div>
            <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
              Low Confidence (&lt;70%)
            </p>
            <p className="font-mono text-[22px] font-semibold text-on-surface tabular-nums mt-0.5">
              {lowerConfidenceTopics.length}
            </p>
          </div>
          <StatusBadge tone="secondary" mono>
            {knowledgeGraph.edges.length} DAG edges
          </StatusBadge>
        </div>
      </section>

      {/* Two-panel workbench */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-6 bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
            <h2 className="font-headline text-[16px] font-semibold text-on-surface">
              Topics &amp; Source Evidence
            </h2>
            <span className="font-mono text-[11px] text-on-surface-variant">
              {reviewQueue.length} item(s)
            </span>
          </div>

          {reviewQueue.length === 0 ? (
            <p className="font-body text-[13px] text-on-surface-variant py-6 text-center">
              No identified topics yet. Upload a document and run topic identification first.
            </p>
          ) : (
            <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1">
              {reviewQueue.map((topic) => {
                const selected = activeTopic?.id === topic.id;
                const decision = localDecisions[topic.id];
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopicId(topic.id)}
                    className={`text-left p-3 rounded-md border flex flex-col gap-1 transition-colors ${
                      selected
                        ? "bg-surface-elevated border-primary"
                        : "bg-surface border-outline-subtle hover:border-secondary"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[13px] font-semibold text-on-surface">
                        {topic.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {decision && (
                          <StatusBadge tone={decision.tone}>
                            {decision.label}
                          </StatusBadge>
                        )}
                        <StatusBadge tone="neutral" mono>
                          {topic.confidence != null
                            ? `${Math.round(topic.confidence * 100)}%`
                            : "—"}
                        </StatusBadge>
                      </div>
                    </div>
                    <p className="font-mono text-[11px] text-secondary">
                      Sources:{" "}
                      {(topic.source_material_ids || [])
                        .map((id) => materialNameById.get(id) || id)
                        .join(", ")}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Panel: Scoring Rationale + Preview Expert Controls */}
        <div className="xl:col-span-6 bg-surface-card border border-outline rounded-lg p-5 flex flex-col justify-between gap-4">
          {activeTopic ? (
            <>
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
                  <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                    Classification &amp; Governance
                  </h2>
                  <StatusBadge tone={currentDecision?.tone || "secondary"}>
                    {currentDecision?.label || "Rule-Based Output"}
                  </StatusBadge>
                </div>

                <div className="p-3 rounded-md bg-surface border border-outline-subtle flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                    Topic Description
                  </span>
                  <p className="font-body text-[13px] text-on-surface">
                    {activeTopic.description}
                  </p>
                </div>

                <div className="p-3 rounded-md bg-surface-elevated border border-primary/50 flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase tracking-wider text-on-primary-container">
                    Transparent Formula Rationale
                  </span>
                  <p className="font-body text-[13px] text-on-surface">
                    {activeTopic.rationale}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-3 border-t border-outline-subtle">
                <span className="font-mono text-[10px] uppercase tracking-wider text-warning">
                  Prototype Preview Controls (Session-Only · No Backend Review Endpoint)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLocalReview("Approved", "success")}
                    className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-[12px] font-semibold hover:opacity-90"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLocalReview("Rejected", "danger")}
                    className="px-3 py-1.5 rounded bg-surface-elevated border border-danger text-danger font-label text-[12px] hover:bg-danger-container/20"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLocalReview("Needs Revision", "warning")}
                    className="px-3 py-1.5 rounded bg-surface-elevated border border-outline text-on-surface font-label text-[12px] hover:border-warning"
                  >
                    Request Changes
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-10 text-center font-body text-[13px] text-on-surface-variant">
              Select a topic on the left to inspect its scoring rationale.
            </div>
          )}
        </div>
      </section>

      {/* Audit History */}
      <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-[16px] font-semibold text-on-surface">
            Session Validation Log
          </h2>
          <ShieldCheck size={17} className="text-success" />
        </div>
        {auditLog.length === 0 ? (
          <p className="font-body text-[13px] text-on-surface-variant">
            Run &ldquo;Validate Prerequisite Graph&rdquo; or review a topic above to record session validation events.
          </p>
        ) : (
          <div className="divide-y divide-outline-subtle">
            {auditLog.map((entry) => (
              <div
                key={entry.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[13px]"
              >
                <span className="text-on-surface">
                  <span className="font-medium">{entry.actor}</span> {entry.action}
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {entry.time}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
