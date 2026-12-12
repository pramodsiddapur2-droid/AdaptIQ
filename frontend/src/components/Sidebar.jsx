import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  Database,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  Network,
  Repeat,
  Route,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  UserRound,
  X,
  ClipboardCheck,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

export const NAV_GROUPS = [
  {
    label: "Overview",
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Knowledge Intelligence",
    items: [
      { id: "library", label: "Document Library", icon: FolderKanban },
      { id: "pipeline", label: "Processing Pipeline", icon: ArrowLeftRight },
      { id: "graph", label: "Knowledge Graph", icon: Network },
      { id: "health", label: "Content Health", icon: ShieldAlert },
    ],
  },
  {
    label: "My Learning",
    items: [
      { id: "roadmap", label: "Learning Roadmap", icon: Route },
      { id: "schedule", label: "My Schedule", icon: CalendarDays },
      { id: "practice", label: "Practice & Quizzes", icon: ClipboardCheck },
      { id: "revision", label: "Revision Centre", icon: Repeat },
    ],
  },
  {
    label: "Insights & review",
    items: [
      { id: "team", label: "Team Overview", icon: Users },
      { id: "analytics", label: "Analytics", icon: BarChart3 },
      { id: "expert-review", label: "Expert Review", icon: ShieldCheck },
    ],
  },
];

export default function Sidebar({ isOpen, onClose }) {
  const {
    activePage,
    setActivePage,
    materials,
    topics,
    activePlan,
    backendStatus,
    notify,
  } = useWorkspace();

  const failedOrQueuedCount = materials.filter(
    (m) => m.extraction_status !== "completed"
  ).length;
  const generalOrLowConfTopics = topics.filter(
    (t) => t.category === "general" || (t.confidence != null && t.confidence < 0.7)
  ).length;
  const healthBadgeCount = failedOrQueuedCount + generalOrLowConfTopics;

  const revisionCount = activePlan
    ? activePlan.items.filter((item) => item.activity_type === "revision").length
    : 0;

  function handleNavClick(id) {
    setActivePage(id);
    onClose();
  }

  return (
    <aside
      id="app-sidebar"
      className={`app-sidebar fixed lg:sticky inset-y-0 left-0 z-40 w-[280px] max-w-[86vw] shrink-0 lg:h-screen bg-surface-sidebar border-r border-outline flex flex-col justify-between transform transition-transform duration-200 ease-out lg:translate-x-0 lg:visible ${
        isOpen ? "translate-x-0 visible" : "-translate-x-full invisible"
      }`}
    >
      <div className="min-h-0 flex flex-col flex-1">
        {/* Brand & Engine Status */}
        <div className="px-4 py-4 border-b border-outline-subtle flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleNavClick("dashboard")}
              className="flex items-center gap-2 text-on-surface text-left"
            >
              <svg
                className="w-6 h-6 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="2"
                  y="2"
                  width="20"
                  height="20"
                  rx="5"
                  fill="var(--color-primary-container)"
                  stroke="var(--color-primary)"
                  strokeWidth="1.5"
                />
                <circle cx="8" cy="16" r="2" fill="var(--color-success)" />
                <circle cx="12" cy="10" r="2" fill="var(--color-primary)" />
                <circle cx="17" cy="7" r="2" fill="var(--color-secondary)" />
                <path
                  d="M9.4 14.4L11 11.6M13.6 9.1L15.4 7.9"
                  stroke="var(--color-on-surface)"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-headline text-[18px] font-semibold text-on-surface tracking-tight">
                Adapt<span className="text-primary">IQ</span>
              </span>
            </button>
            <button
              type="button"
              className="lg:hidden rounded p-1 text-on-surface-variant hover:text-on-surface hover:bg-surface-card"
              onClick={onClose}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-surface-card border border-outline-subtle">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                backendStatus === "online"
                  ? "bg-primary"
                  : backendStatus === "offline"
                    ? "bg-danger"
                    : "bg-warning"
              }`}
            />
            <span className="font-mono text-[11px] text-on-surface-variant truncate">
              Rule-based · {materials.length}{" "}
              {materials.length === 1 ? "document" : "documents"}
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav
          aria-label="Primary"
          className="px-3 py-4 flex flex-col gap-4 overflow-y-auto flex-1"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-2 mb-1 font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                {group.label}
              </p>
              <ul className="flex flex-col gap-1">
                {group.items.map(({ id, label, icon: Icon }) => {
                  const isActive = activePage === id;
                  const badge =
                    id === "health" && healthBadgeCount > 0
                      ? {
                          value: healthBadgeCount,
                          cls: "bg-warning-container text-on-warning-container",
                        }
                      : id === "revision" && revisionCount > 0
                        ? {
                            value: revisionCount,
                            cls: "bg-secondary-container text-on-secondary-container",
                          }
                        : null;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => handleNavClick(id)}
                        aria-current={isActive ? "page" : undefined}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded text-left font-label text-[13px] font-medium transition-colors duration-150 ${
                          isActive
                            ? "bg-primary-container text-on-primary-container border border-outline"
                            : "text-on-surface-variant hover:text-on-surface hover:bg-surface-card border border-transparent"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon size={17} className="shrink-0" aria-hidden="true" />
                          <span className="truncate">{label}</span>
                        </span>
                        {badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] tabular-nums shrink-0 ${badge.cls}`}
                          >
                            {badge.value}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Footer */}
      <div className="px-3 py-3 border-t border-outline-subtle flex flex-col gap-1">
        <button
          type="button"
          onClick={() => {
            onClose();
            notify({
              type: "info",
              title: "AdaptIQ Engine Guide",
              message:
                "Upload PDF/DOCX docs → Identify Topics → Inspect Knowledge Graph → Generate & Adapt your Plan.",
            });
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-card font-label text-[12px] font-medium transition-colors"
        >
          <HelpCircle size={16} aria-hidden="true" />
          <span>Help &amp; support</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavClick("schedule")}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-card font-label text-[12px] font-medium transition-colors"
        >
          <Settings size={16} aria-hidden="true" />
          <span>Schedule settings</span>
        </button>
        <div className="mt-1 pt-2 border-t border-outline-subtle flex items-center gap-2 px-1.5">
          <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container border border-outline flex items-center justify-center shrink-0">
            <UserRound size={15} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-label text-[12px] font-medium text-on-surface truncate">
              Personal learner
            </p>
            <p className="font-body text-[11px] text-on-surface-variant truncate">
              Local workspace
            </p>
          </div>
          <Database size={14} className="text-muted shrink-0" aria-hidden="true" />
        </div>
      </div>
    </aside>
  );
}
