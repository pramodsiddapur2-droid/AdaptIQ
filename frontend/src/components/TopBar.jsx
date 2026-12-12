import { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronRight,
  Database,
  Menu,
  Network,
  RefreshCw,
  Search,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

const PAGE_META = {
  dashboard: { section: "Overview", title: "Dashboard" },
  library: { section: "Knowledge Intelligence", title: "Document Library" },
  pipeline: { section: "Knowledge Intelligence", title: "Processing Pipeline" },
  graph: { section: "Knowledge Intelligence", title: "Knowledge Graph" },
  health: { section: "Knowledge Intelligence", title: "Content Health" },
  roadmap: { section: "My Learning", title: "Learning Roadmap" },
  schedule: { section: "My Learning", title: "My Schedule" },
  practice: { section: "My Learning", title: "Practice & Quizzes" },
  revision: { section: "My Learning", title: "Revision Centre" },
  team: { section: "Organization", title: "Team Overview" },
  analytics: { section: "Organization", title: "Analytics" },
  "expert-review": { section: "Organization", title: "Expert Review" },
};

export default function TopBar({ onOpenSidebar, sidebarOpen }) {
  const {
    activePage,
    setActivePage,
    globalSearch,
    setGlobalSearch,
    backendStatus,
    topics,
    materials,
    activePlan,
    refreshAll,
    notify,
  } = useWorkspace();

  const [alertsOpen, setAlertsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const searchInputRef = useRef(null);
  const alertsRef = useRef(null);

  const meta = PAGE_META[activePage] || PAGE_META.dashboard;

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === "Escape") {
        setAlertsOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (alertsRef.current && !alertsRef.current.contains(event.target)) {
        setAlertsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const synced = await refreshAll();
      notify(
        synced
          ? {
              type: "success",
              title: "Workspace synced",
              message: "Fetched latest materials, topics, graph, and active plan.",
            }
          : {
              type: "error",
              title: "Workspace sync incomplete",
              message:
                "Some backend requests failed. Check the page error messages and retry.",
            }
      );
    } finally {
      setRefreshing(false);
    }
  }

  const pendingNotifications = [];
  if (materials.length > 0 && topics.length === 0) {
    pendingNotifications.push({
      id: "unidentified",
      title: "Documents awaiting topic analysis",
      detail: `${materials.length} ${materials.length === 1 ? "uploaded file is" : "uploaded files are"} ready for topic identification.`,
      target: "pipeline",
    });
  }
  if (activePlan?.deferred_topics?.length > 0) {
    pendingNotifications.push({
      id: "deferred",
      title: `${activePlan.deferred_topics.length} deferred topic(s)`,
      detail: "Increase daily hours in My Schedule to include deferred topics.",
      target: "schedule",
    });
  }
  return (
    <header className="app-topbar shrink-0 border-b flex items-center justify-between gap-3 sticky top-0 z-20">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          className="lg:hidden p-1.5 rounded bg-surface-card border border-outline text-on-surface-variant hover:text-on-surface"
          onClick={onOpenSidebar}
          aria-label="Open navigation"
          aria-controls="app-sidebar"
          aria-expanded={sidebarOpen}
        >
          <Menu size={18} />
        </button>
        <nav
          aria-label="Breadcrumb"
          className="hidden sm:flex items-center gap-1.5 font-label text-[12px] font-medium text-on-surface-variant"
        >
          <span>{meta.section}</span>
          <ChevronRight size={14} className="text-muted" aria-hidden="true" />
          <span className="text-on-surface">{meta.title}</span>
        </nav>
        <span className="sm:hidden font-label text-[13px] font-semibold text-on-surface truncate">
          {meta.title}
        </span>
      </div>

      <div className="flex items-center gap-2 md:gap-3">
        {/* Global Search */}
        <div className="relative hidden md:block w-56 lg:w-72">
          <Search
            size={14}
            className="text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search documents, topics, plans..."
            aria-label="Global workspace search"
            className="w-full pl-8 pr-12 py-1.5 rounded bg-surface-card border border-outline text-[12px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-outline bg-surface px-1 py-0.5 font-mono text-[10px] text-on-surface-variant">
            Ctrl K
          </span>
        </div>

        {/* Workspace Pill */}
        <div
          className="hidden xl:inline-flex items-center gap-2 px-3 py-1.5 rounded bg-surface-card border border-outline text-[12px] font-medium text-on-surface"
          title="Single-user workspace; backend status is shown beside it"
        >
          <Database size={14} className="text-secondary" aria-hidden="true" />
          <span>Local workspace</span>
        </div>

        {/* Backend Health Indicator */}
        <div
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[11px] ${
            backendStatus === "online"
              ? "border-primary/30 bg-success-container/60 text-on-success-container"
              : backendStatus === "offline"
                ? "border-danger/30 bg-danger-container/60 text-on-danger-container"
                : "border-outline bg-surface-card text-on-surface-variant"
          }`}
          role="status"
          aria-live="polite"
          title="FastAPI /health status"
        >
          {backendStatus === "offline" ? (
            <WifiOff size={12} />
          ) : (
            <Wifi size={12} />
          )}
          <span>
            {backendStatus === "online"
              ? "API Online"
              : backendStatus === "offline"
                ? "API Offline"
                : "Connecting"}
          </span>
        </div>

        {/* Engine Status Pill */}
        <button
          type="button"
          onClick={() => setActivePage("graph")}
          className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 rounded bg-primary-container border border-outline text-on-primary-container font-label text-[11px] font-semibold hover:opacity-90 transition-opacity"
        >
          <Network size={13} aria-hidden="true" />
          <span>
            {topics.length} {topics.length === 1 ? "topic" : "topics"} mapped
          </span>
        </button>

        {/* Refresh Button */}
        <button
          type="button"
          onClick={handleRefresh}
          aria-label="Sync workspace with backend"
          title="Sync workspace with backend"
          className="p-1.5 rounded bg-surface-card border border-outline text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <RefreshCw
            size={16}
            className={refreshing ? "animate-spin text-primary" : ""}
          />
        </button>

        {/* Notifications */}
        <div className="relative" ref={alertsRef}>
          <button
            type="button"
            onClick={() => setAlertsOpen((open) => !open)}
            aria-label="Notifications"
            className="relative p-1.5 rounded bg-surface-card border border-outline text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <Bell size={16} aria-hidden="true" />
            {pendingNotifications.length > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-primary" />
            )}
          </button>

          {alertsOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-lg bg-surface-elevated border border-outline shadow-2xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-outline-subtle">
                <span className="font-title text-[13px] font-semibold text-on-surface">
                  Workspace Notices
                </span>
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {pendingNotifications.length}{" "}
                  {pendingNotifications.length === 1 ? "item" : "items"}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {pendingNotifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.target);
                      setAlertsOpen(false);
                    }}
                    className="text-left p-2 rounded bg-surface-card border border-outline-subtle hover:border-primary transition-colors"
                  >
                    <p className="font-label text-[12px] font-semibold text-on-surface">
                      {item.title}
                    </p>
                    <p className="font-body text-[11px] text-on-surface-variant mt-0.5">
                      {item.detail}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>
    </header>
  );
}
