import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import ToastContainer from "./components/ToastContainer.jsx";
import TopBar from "./components/TopBar.jsx";
import { WorkspaceProvider, useWorkspace } from "./context/WorkspaceContext.jsx";
import TeamAnalyticsPage from "./features/analytics/TeamAnalyticsPage.jsx";
import DashboardPage from "./features/dashboard/DashboardPage.jsx";
import DocumentLibraryPage from "./features/documents/DocumentLibraryPage.jsx";
import ContentHealthPage from "./features/health/ContentHealthPage.jsx";
import KnowledgeGraphPage from "./features/knowledge/KnowledgeGraphPage.jsx";
import PracticeRevisionPage from "./features/practice/PracticeRevisionPage.jsx";
import LearningRoadmapPage from "./features/roadmap/LearningRoadmapPage.jsx";
import MySchedulePage from "./features/roadmap/MySchedulePage.jsx";

const VALID_PAGES = new Set([
  "dashboard",
  "library",
  "pipeline",
  "graph",
  "health",
  "roadmap",
  "schedule",
  "practice",
  "revision",
  "team",
  "analytics",
  "expert-review",
]);

function AppShell() {
  const {
    activePage,
    setActivePage,
    backendStatus,
    materialsLoading,
    materialsError,
    knowledgeLoading,
    knowledgeError,
    planLoading,
    planError,
    refreshAll,
  } = useWorkspace();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [prefilledGoal, setPrefilledGoal] = useState("");

  const workspaceLoading =
    backendStatus === "checking" ||
    materialsLoading ||
    knowledgeLoading ||
    planLoading;
  const workspaceError =
    backendStatus === "offline"
      ? "The backend is offline; displayed workspace metrics may be stale or unavailable."
      : materialsError || knowledgeError || planError;

  // Sync page with URL hash on initial load and hashchange
  useEffect(() => {
    function syncFromHash() {
      const hashPage = window.location.hash.replace(/^#/, "").trim();
      if (VALID_PAGES.has(hashPage)) {
        setActivePage(hashPage);
      }
    }
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [setActivePage]);

  useEffect(() => {
    const nextHash = `#${activePage}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [activePage]);

  function renderPage() {
    switch (activePage) {
      case "dashboard":
        return <DashboardPage onPlanTopic={setPrefilledGoal} />;
      case "library":
        return <DocumentLibraryPage mode="library" />;
      case "pipeline":
        return <DocumentLibraryPage mode="pipeline" />;
      case "graph":
        return <KnowledgeGraphPage onPlanTopic={setPrefilledGoal} />;
      case "health":
      case "expert-review":
        return <ContentHealthPage />;
      case "roadmap":
        return <LearningRoadmapPage prefilledGoal={prefilledGoal} />;
      case "schedule":
        return <MySchedulePage />;
      case "practice":
        return <PracticeRevisionPage mode="practice" />;
      case "revision":
        return <PracticeRevisionPage mode="revision" />;
      case "team":
        return <TeamAnalyticsPage mode="team" />;
      case "analytics":
        return <TeamAnalyticsPage mode="analytics" />;
      default:
        return <DashboardPage onPlanTopic={setPrefilledGoal} />;
    }
  }

  return (
    <div className="app-shell min-h-screen bg-surface text-on-surface flex flex-col lg:flex-row">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 bg-surface/80 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          onOpenSidebar={() => setSidebarOpen(true)}
          sidebarOpen={sidebarOpen}
        />
        {workspaceError ? (
          <div
            role="alert"
            className="mx-4 mt-4 rounded-md border border-danger/50 bg-danger-container/40 px-4 py-3 text-[12px] text-on-danger-container sm:mx-6 lg:mx-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>{workspaceError}</p>
              <button
                type="button"
                onClick={() => refreshAll()}
                className="font-label font-semibold underline underline-offset-2"
              >
                Retry workspace sync
              </button>
            </div>
          </div>
        ) : workspaceLoading ? (
          <p
            role="status"
            className="mx-4 mt-4 text-[12px] text-on-surface-variant sm:mx-6 lg:mx-8"
          >
            Connecting to the backend and loading workspace data…
          </p>
        ) : null}
        <main className="app-main flex-1">
          {renderPage()}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <AppShell />
    </WorkspaceProvider>
  );
}
