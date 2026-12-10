import { useEffect, useRef, useState } from "react";
import Dashboard from "./features/dashboard/Dashboard.jsx";
import Sidebar from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeTimeout = useRef(null);

  function showNotice(message) {
    setNotice(message);
    window.clearTimeout(noticeTimeout.current);
    noticeTimeout.current = window.setTimeout(() => setNotice(""), 3200);
  }

  useEffect(() => () => window.clearTimeout(noticeTimeout.current), []);

  function handleNavigate(section) {
    setSidebarOpen(false);
    if (section !== "dashboard") {
      showNotice("This section is planned for a later AdaptIQ stage.");
    }
  }

  return (
    <div className="app-shell min-h-screen text-slate-100">
      {sidebarOpen && (
        <button
          aria-label="Close navigation menu"
          className="fixed inset-0 z-30 bg-black/70 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <Sidebar
        isOpen={sidebarOpen}
        onNavigate={handleNavigate}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="min-w-0 flex-1 lg:pl-[250px]">
        <TopBar
          onOpenSidebar={() => setSidebarOpen(true)}
          onNotice={showNotice}
        />
        <Dashboard onNotice={showNotice} />
      </div>
      {notice && (
        <div className="toast-message" role="status" aria-live="polite">
          {notice}
        </div>
      )}
    </div>
  );
}
