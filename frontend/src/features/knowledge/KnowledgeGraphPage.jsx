import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  GitBranch,
  Loader2,
  Network,
  RotateCcw,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import EmptyState from "../../components/EmptyState.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useWorkspace } from "../../context/WorkspaceContext.jsx";
import { detectTopicPrerequisites, getTopic } from "../../services/api.js";

const NODE_WIDTH = 186;
const NODE_HEIGHT = 92;
const COL_GAP = 72;
const ROW_GAP = 28;
const PADDING_X = 28;
const PADDING_Y = 28;

/**
 * Computes a deterministic left-to-right layered DAG layout from backend nodes & edges.
 * Edge contract: { topic_id, prerequisite_topic_id } means prerequisite_topic_id -> topic_id.
 */
function computeGraphLayout(nodes, edges) {
  if (!nodes || nodes.length === 0) {
    return { positioned: [], links: [], width: 760, height: 420 };
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const prereqsByNode = new Map(nodes.map((n) => [n.id, []]));
  const dependentsByNode = new Map(nodes.map((n) => [n.id, []]));

  for (const edge of edges) {
    if (nodeMap.has(edge.topic_id) && nodeMap.has(edge.prerequisite_topic_id)) {
      prereqsByNode.get(edge.topic_id).push(edge.prerequisite_topic_id);
      dependentsByNode.get(edge.prerequisite_topic_id).push(edge.topic_id);
    }
  }

  // Longest-path layer assignment with cycle guard
  const layerMap = new Map();
  const visiting = new Set();

  function getLayer(id) {
    if (layerMap.has(id)) return layerMap.get(id);
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const prereqs = prereqsByNode.get(id) || [];
    const layer =
      prereqs.length === 0
        ? 0
        : Math.max(...prereqs.map((pid) => getLayer(pid))) + 1;
    visiting.delete(id);
    layerMap.set(id, layer);
    return layer;
  }

  nodes.forEach((n) => getLayer(n.id));

  const layers = new Map();
  nodes.forEach((n) => {
    const l = layerMap.get(n.id) ?? 0;
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l).push(n);
  });

  const maxLayer = Math.max(...layers.keys(), 0);
  const maxRows = Math.max(
    ...[...layers.values()].map((list) => list.length),
    1
  );

  const stageWidth = Math.max(
    780,
    PADDING_X * 2 + (maxLayer + 1) * NODE_WIDTH + maxLayer * COL_GAP
  );
  const stageHeight = Math.max(
    440,
    PADDING_Y * 2 + maxRows * NODE_HEIGHT + (maxRows - 1) * ROW_GAP
  );

  const coords = new Map();
  const positioned = [];

  for (let l = 0; l <= maxLayer; l += 1) {
    const colNodes = (layers.get(l) || []).slice().sort((a, b) => {
      if (b.importance_score !== a.importance_score) {
        return b.importance_score - a.importance_score;
      }
      return a.name.localeCompare(b.name);
    });
    const colHeight =
      colNodes.length * NODE_HEIGHT + Math.max(0, colNodes.length - 1) * ROW_GAP;
    const startY = Math.max(PADDING_Y, (stageHeight - colHeight) / 2);
    const x = PADDING_X + l * (NODE_WIDTH + COL_GAP);

    colNodes.forEach((node, idx) => {
      const y = startY + idx * (NODE_HEIGHT + ROW_GAP);
      coords.set(node.id, { x, y });
      positioned.push({ ...node, x, y, layer: l });
    });
  }

  const links = [];
  for (const edge of edges) {
    const from = coords.get(edge.prerequisite_topic_id);
    const to = coords.get(edge.topic_id);
    if (!from || !to) continue;
    const x1 = from.x + NODE_WIDTH;
    const y1 = from.y + NODE_HEIGHT / 2;
    const x2 = to.x;
    const y2 = to.y + NODE_HEIGHT / 2;
    const dx = Math.max(36, (x2 - x1) * 0.5);
    const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
    links.push({
      id: `${edge.prerequisite_topic_id}->${edge.topic_id}`,
      fromId: edge.prerequisite_topic_id,
      toId: edge.topic_id,
      path,
    });
  }

  return { positioned, links, width: stageWidth, height: stageHeight };
}

export default function KnowledgeGraphPage({ onPlanTopic }) {
  const {
    topics,
    knowledgeGraph,
    knowledgeLoading,
    knowledgeError,
    refreshKnowledge,
    materials,
    globalSearch,
    setActivePage,
    notify,
  } = useWorkspace();

  const [filterMode, setFilterMode] = useState("all");
  const [localSearch, setLocalSearch] = useState("");
  const [zoom, setZoom] = useState(1);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [topicDetail, setTopicDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detecting, setDetecting] = useState(false);

  const nodes = knowledgeGraph.nodes || [];
  const edges = knowledgeGraph.edges || [];

  const materialNameById = useMemo(
    () => new Map(materials.map((m) => [m.id, m.filename])),
    [materials]
  );

  const topicNameById = useMemo(
    () => new Map(nodes.map((n) => [n.id, n.name])),
    [nodes]
  );

  useEffect(() => {
    if (!selectedTopicId && nodes.length > 0) {
      setSelectedTopicId(nodes[0].id);
    } else if (
      selectedTopicId &&
      nodes.length > 0 &&
      !nodes.some((n) => n.id === selectedTopicId)
    ) {
      setSelectedTopicId(nodes[0].id);
    }
  }, [nodes, selectedTopicId]);

  useEffect(() => {
    if (!selectedTopicId) {
      setTopicDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    getTopic(selectedTopicId)
      .then((res) => {
        if (active) setTopicDetail(res);
      })
      .catch(() => {
        if (active) setTopicDetail(null);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTopicId]);

  const layout = useMemo(() => computeGraphLayout(nodes, edges), [nodes, edges]);

  const searchTerm = (localSearch || globalSearch).trim().toLowerCase();

  function isNodeHighlighted(node) {
    if (filterMode === "foundational" && !node.is_foundational) return false;
    if (filterMode === "critical" && !node.is_production_critical) return false;
    if (filterMode === "beginner" && node.difficulty_level !== "beginner")
      return false;
    if (filterMode === "intermediate" && node.difficulty_level !== "intermediate")
      return false;
    if (filterMode === "advanced" && node.difficulty_level !== "advanced")
      return false;
    if (searchTerm) {
      const match =
        node.name.toLowerCase().includes(searchTerm) ||
        node.category.toLowerCase().includes(searchTerm) ||
        (node.description || "").toLowerCase().includes(searchTerm);
      if (!match) return false;
    }
    return true;
  }

  async function handleDetectPrerequisites() {
    setDetecting(true);
    try {
      const res = await detectTopicPrerequisites();
      await refreshKnowledge();
      if (selectedTopicId) {
        getTopic(selectedTopicId).then(setTopicDetail).catch(() => {});
      }
      notify({
        type: "success",
        title: "Prerequisite graph validated",
        message: `${res.total} prerequisite edge(s) verified with no cycles.`,
      });
    } catch (error) {
      notify({
        type: "error",
        title: "Prerequisite detection failed",
        message: error.message || "Could not detect prerequisites.",
      });
    } finally {
      setDetecting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Filter Tabs */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[26px] md:text-[32px] font-bold tracking-tight text-on-surface">
            See how knowledge connects.
          </h1>
          <p className="font-body text-[14px] text-on-surface-variant">
            Prerequisite relationships and topic importance extracted from your uploaded documents.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Graph filters"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-surface-card border border-outline self-start"
        >
          {[
            { id: "all", label: "All Topics" },
            { id: "foundational", label: "Foundational" },
            { id: "critical", label: "Production-Critical" },
            { id: "beginner", label: "Beginner" },
            { id: "intermediate", label: "Intermediate" },
            { id: "advanced", label: "Advanced" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1 rounded font-label text-[12px] font-medium transition-colors ${
                filterMode === tab.id
                  ? "bg-surface-elevated text-on-surface border border-outline"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {knowledgeError && (
        <div className="rounded-md border border-danger/50 bg-danger-container/40 p-3 text-[13px] text-on-danger-container flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{knowledgeError}</span>
        </div>
      )}

      {knowledgeLoading ? (
        <div className="bg-surface-card border border-outline rounded-lg p-12 flex items-center justify-center gap-2 text-on-surface-variant text-[13px]">
          <Loader2 size={18} className="animate-spin text-primary" />
          <span>Loading knowledge graph...</span>
        </div>
      ) : nodes.length === 0 ? (
        <EmptyState
          icon={Network}
          title="Knowledge graph is empty"
          description="Upload a PDF or DOCX document and run Topic Identification in the Processing Pipeline to populate topics and prerequisite edges."
          actionLabel="Go to Document Library"
          onAction={() => setActivePage("library")}
        />
      ) : (
        <>
          {/* Graph Canvas + Node Inspector */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <section className="xl:col-span-8 bg-surface-card border border-outline rounded-lg flex flex-col overflow-hidden">
              {/* Toolbar */}
              <div className="px-4 py-3 border-b border-outline bg-surface-sidebar flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 font-label text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-success">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                    Foundational
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-danger">
                    <span className="w-2.5 h-2.5 rounded-full bg-danger" />
                    Production-Critical
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-on-primary-container">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                    Selected
                  </span>
                  <span className="font-mono text-on-surface-variant">
                    {nodes.length} nodes · {edges.length} edges
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <Search
                      size={13}
                      className="text-on-surface-variant absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="search"
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      placeholder="Find node..."
                      className="w-36 pl-7 pr-2 py-1 rounded bg-surface-card border border-outline text-[11px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleDetectPrerequisites}
                    disabled={detecting}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary-container border border-primary/40 text-on-primary-container font-label text-[11px] font-semibold hover:opacity-90 disabled:opacity-60"
                  >
                    {detecting ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <GitBranch size={12} />
                    )}
                    <span>Detect Prerequisites</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}
                    aria-label="Zoom in"
                    className="p-1.5 rounded bg-surface-card border border-outline text-on-surface-variant hover:text-on-surface"
                  >
                    <ZoomIn size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.1).toFixed(2)))}
                    aria-label="Zoom out"
                    className="p-1.5 rounded bg-surface-card border border-outline text-on-surface-variant hover:text-on-surface"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setFilterMode("all");
                      setLocalSearch("");
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-card border border-outline font-label text-[11px] text-on-surface-variant hover:text-on-surface"
                  >
                    <RotateCcw size={12} />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Viewport */}
              <div className="relative graph-grid overflow-auto p-4 min-h-[480px] flex items-center justify-start">
                <div
                  className="relative shrink-0 origin-top-left transition-transform duration-150"
                  style={{
                    width: `${layout.width}px`,
                    height: `${layout.height}px`,
                    transform: `scale(${zoom})`,
                  }}
                >
                  <svg
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                    fill="none"
                  >
                    <defs>
                      <marker
                        id="arrow-default"
                        markerWidth="8"
                        markerHeight="8"
                        refX="7"
                        refY="4"
                        orient="auto"
                      >
                        <path d="M0,0 L8,4 L0,8 Z" fill="var(--color-muted)" />
                      </marker>
                      <marker
                        id="arrow-active"
                        markerWidth="8"
                        markerHeight="8"
                        refX="7"
                        refY="4"
                        orient="auto"
                      >
                        <path d="M0,0 L8,4 L0,8 Z" fill="var(--color-primary)" />
                      </marker>
                    </defs>

                    {layout.links.map((link) => {
                      const isConnected =
                        link.fromId === selectedTopicId ||
                        link.toId === selectedTopicId;
                      return (
                        <path
                          key={link.id}
                          d={link.path}
                          stroke={
                            isConnected
                              ? "var(--color-primary)"
                              : "var(--color-outline)"
                          }
                          strokeWidth={isConnected ? 2.2 : 1.6}
                          strokeDasharray={isConnected ? undefined : "4 3"}
                          markerEnd={
                            isConnected
                              ? "url(#arrow-active)"
                              : "url(#arrow-default)"
                          }
                        />
                      );
                    })}
                  </svg>

                  {layout.positioned.map((node) => {
                    const highlighted = isNodeHighlighted(node);
                    const isSelected = node.id === selectedTopicId;
                    const borderStyle = isSelected
                      ? "bg-primary-container border-2 border-primary active-node-glow"
                      : node.is_production_critical
                        ? "bg-surface-elevated border border-danger/70 hover:border-danger"
                        : node.is_foundational
                          ? "bg-surface-elevated border border-success/70 hover:border-success"
                          : "bg-surface border border-outline hover:border-secondary";
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedTopicId(node.id)}
                        style={{
                          left: `${node.x}px`,
                          top: `${node.y}px`,
                          width: `${NODE_WIDTH}px`,
                          height: `${NODE_HEIGHT}px`,
                          opacity: highlighted ? 1 : 0.22,
                        }}
                        className={`absolute p-2.5 rounded-md text-left flex flex-col justify-between transition-all duration-150 ${borderStyle}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] uppercase text-on-surface-variant truncate">
                            {node.category} · {node.difficulty_level}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {node.is_foundational && (
                              <span className="px-1 py-0.2 rounded bg-success-container text-on-success-container font-mono text-[9px]">
                                FND
                              </span>
                            )}
                            {node.is_production_critical && (
                              <span className="px-1 py-0.2 rounded bg-danger-container text-on-danger-container font-mono text-[9px]">
                                CRIT
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-title text-[13px] font-semibold text-on-surface leading-tight line-clamp-2">
                          {node.name}
                        </span>
                        <div className="flex items-center justify-between font-mono text-[10px] text-secondary">
                          <span>Imp {Math.round(node.importance_score * 100)}%</span>
                          <span className="text-on-surface-variant">
                            {node.source_material_ids?.length || 0} src
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right Inspector Panel */}
            <aside className="xl:col-span-4 bg-surface-card border border-outline rounded-lg p-5 flex flex-col justify-between gap-5">
              {detailLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-on-surface-variant text-[13px]">
                  <Loader2 size={16} className="animate-spin text-primary" />
                  <span>Loading topic intelligence...</span>
                </div>
              ) : topicDetail ? (
                <>
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3 border-b border-outline-subtle pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge tone="primary">
                            {topicDetail.category}
                          </StatusBadge>
                          <StatusBadge tone="neutral">
                            {topicDetail.difficulty_level}
                          </StatusBadge>
                          {topicDetail.is_foundational && (
                            <StatusBadge tone="success">Foundational</StatusBadge>
                          )}
                          {topicDetail.is_production_critical && (
                            <StatusBadge tone="danger">
                              Production-Critical
                            </StatusBadge>
                          )}
                        </div>
                        <h2 className="font-headline text-[20px] font-semibold text-on-surface mt-2">
                          {topicDetail.name}
                        </h2>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-label text-[11px] text-on-surface-variant">
                          Importance
                        </span>
                        <p className="font-mono text-[18px] font-semibold text-primary tabular-nums">
                          {Math.round(topicDetail.importance_score * 100)} / 100
                        </p>
                      </div>
                    </div>

                    <p className="font-body text-[13px] text-on-surface-variant leading-relaxed">
                      {topicDetail.description || "No description provided."}
                    </p>

                    <div className="grid grid-cols-2 gap-3 p-3 rounded-md bg-surface border border-outline-subtle">
                      <div>
                        <p className="font-label text-[11px] text-on-surface-variant">
                          Evidence Confidence
                        </p>
                        <p className="font-mono text-[14px] font-semibold text-secondary tabular-nums">
                          {topicDetail.confidence != null
                            ? `${Math.round(topicDetail.confidence * 100)}%`
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="font-label text-[11px] text-on-surface-variant">
                          Source Chunks
                        </p>
                        <p className="font-mono text-[14px] font-semibold text-on-surface tabular-nums">
                          {topicDetail.source_chunk_ids?.length || 0} chunk(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Prerequisite Topics
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {topicDetail.prerequisite_topic_ids?.length > 0 ? (
                          topicDetail.prerequisite_topic_ids.map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => setSelectedTopicId(pid)}
                              className="px-2.5 py-1 rounded bg-success-container text-on-success-container font-label text-[11px] font-medium hover:opacity-90"
                            >
                              {topicNameById.get(pid) || pid}
                            </button>
                          ))
                        ) : (
                          <span className="font-body text-[12px] text-on-surface-variant">
                            None (root prerequisite)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Dependent Topics (Unlocks)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {topicDetail.dependent_topic_ids?.length > 0 ? (
                          topicDetail.dependent_topic_ids.map((did) => (
                            <button
                              key={did}
                              type="button"
                              onClick={() => setSelectedTopicId(did)}
                              className="px-2.5 py-1 rounded bg-surface-elevated border border-outline text-on-surface font-label text-[11px] font-medium hover:border-primary"
                            >
                              {topicNameById.get(did) || did}
                            </button>
                          ))
                        ) : (
                          <span className="font-body text-[12px] text-on-surface-variant">
                            Leaf topic (no downstream dependents)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        Source Materials
                      </p>
                      <ul className="flex flex-col gap-1 font-mono text-[11px] text-secondary">
                        {(topicDetail.source_material_ids || []).map((mid) => (
                          <li key={mid}>
                            {materialNameById.get(mid) || mid}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-3 rounded bg-surface border border-outline-subtle">
                      <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
                        Scoring Rationale
                      </p>
                      <p className="font-body text-[12px] text-on-surface-variant leading-relaxed">
                        {topicDetail.rationale}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onPlanTopic) {
                        onPlanTopic(`Learn ${topicDetail.name}`);
                      }
                      setActivePage("roadmap");
                    }}
                    className="w-full px-4 py-2.5 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 transition-opacity"
                  >
                    Build Plan for {topicDetail.name}
                  </button>
                </>
              ) : (
                <p className="font-body text-[13px] text-on-surface-variant py-6 text-center">
                  Click any node in the graph to inspect its dependencies and scoring rationale.
                </p>
              )}
            </aside>
          </div>

          {/* Topic Intelligence Directory Table */}
          <section className="bg-surface-card border border-outline rounded-lg p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                  Topic Intelligence Catalog
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  All {topics.length} identified topics sorted by weighted importance score.
                </p>
              </div>
              <StatusBadge tone="primary" mono>
                <Sparkles size={11} />
                rule_based
              </StatusBadge>
            </div>

            <div className="overflow-x-auto border border-outline rounded-md">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-outline bg-surface-elevated">
                    <th className="px-4 py-2.5 font-label text-[12px] font-medium text-on-surface-variant">
                      Topic
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-medium text-on-surface-variant">
                      Category
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-medium text-on-surface-variant">
                      Difficulty
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-medium text-on-surface-variant">
                      Importance
                    </th>
                    <th className="px-3 py-2.5 font-label text-[12px] font-medium text-on-surface-variant">
                      Classification
                    </th>
                    <th className="px-4 py-2.5 font-label text-[12px] font-medium text-on-surface-variant">
                      Sources
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-subtle">
                  {topics.map((topic) => (
                    <tr
                      key={topic.id}
                      onClick={() => setSelectedTopicId(topic.id)}
                      className={`cursor-pointer transition-colors ${
                        topic.id === selectedTopicId
                          ? "bg-primary-container/25"
                          : "hover:bg-surface-elevated"
                      }`}
                    >
                      <td className="px-4 py-2.5 font-body text-[13px] font-medium text-on-surface">
                        {topic.name}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-on-surface-variant uppercase">
                        {topic.category}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          tone={
                            topic.difficulty_level === "beginner"
                              ? "success"
                              : topic.difficulty_level === "advanced"
                                ? "danger"
                                : "secondary"
                          }
                        >
                          {topic.difficulty_level}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-primary tabular-nums">
                        {topic.importance_score.toFixed(3)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {topic.is_foundational && (
                            <StatusBadge tone="success">Foundational</StatusBadge>
                          )}
                          {topic.is_production_critical && (
                            <StatusBadge tone="danger">Critical</StatusBadge>
                          )}
                          {!topic.is_foundational && !topic.is_production_critical && (
                            <StatusBadge tone="neutral">Standard</StatusBadge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-secondary">
                        {topic.source_material_ids
                          .map((id) => materialNameById.get(id) || id.slice(0, 8))
                          .join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
