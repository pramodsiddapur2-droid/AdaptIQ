import { useEffect, useState } from "react";
import { Bell, ChevronDown, Menu, Search, Wifi, WifiOff } from "lucide-react";
import { getBackendHealth } from "../services/api.js";

export default function TopBar({ onOpenSidebar, onNotice }) {
  const [backendStatus, setBackendStatus] = useState("checking");

  useEffect(() => {
    let active = true;
    getBackendHealth()
      .then((health) => {
        if (active) {
          setBackendStatus(health.status === "ok" ? "online" : "offline");
        }
      })
      .catch(() => {
        if (active) setBackendStatus("offline");
      });

    return () => {
      active = false;
    };
  }, []);

  const statusText = {
    checking: "Connecting",
    online: "API connected",
    offline: "API offline",
  }[backendStatus];
  const StatusIcon = backendStatus === "offline" ? WifiOff : Wifi;

  return (
    <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-white/[0.06] bg-[#0b0a11]/90 px-4 backdrop-blur-xl sm:px-7 lg:px-9">
      <div className="flex min-w-0 items-center gap-3">
        <button
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
          onClick={onOpenSidebar}
        >
          <Menu size={19} />
        </button>
        <div className="hidden items-center gap-2 text-[10px] text-slate-600 sm:flex">
          Workspace <span className="text-slate-700">/</span>{" "}
          <span className="text-slate-300">Dashboard</span>
        </div>
        <span className="text-[12px] font-medium text-slate-300 sm:hidden">
          Dashboard
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <label className="hidden h-9 w-[205px] items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 md:flex">
          <Search size={14} className="text-slate-600" />
          <input
            aria-label="Search (coming soon)"
            className="w-full bg-transparent text-[10px] text-slate-300 outline-none placeholder:text-slate-600"
            placeholder="Search anything..."
            disabled
          />
          <span className="rounded border border-white/[0.08] px-1 py-0.5 text-[8px] text-slate-600">
            ⌘ K
          </span>
        </label>
        <div
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[9px] sm:flex ${
            backendStatus === "online"
              ? "border-emerald-500/15 bg-emerald-500/[0.06] text-emerald-300"
              : backendStatus === "offline"
                ? "border-rose-500/15 bg-rose-500/[0.06] text-rose-300"
                : "border-white/[0.08] bg-white/[0.03] text-slate-400"
          }`}
          role="status"
          aria-live="polite"
          title="Status from the FastAPI /health endpoint"
        >
          <StatusIcon size={12} />
          {statusText}
        </div>
        <button
          aria-label="Notifications (coming soon)"
          className="relative rounded-xl p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200"
          onClick={() => onNotice("Notifications are planned for a later stage.")}
        >
          <Bell size={17} />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-violet-400 ring-2 ring-[#0b0a11]" />
        </button>
        <button
          className="flex items-center gap-2 rounded-xl py-1 pl-1 transition hover:bg-white/[0.04] sm:pl-2"
          aria-label="Demo learner menu (coming soon)"
          onClick={() => onNotice("Profile settings are planned for a later stage.")}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-400 to-violet-600 text-[9px] font-semibold text-white">
            JD
          </span>
          <span className="hidden text-[10px] font-medium text-slate-300 sm:inline">
            Jordan
          </span>
          <ChevronDown size={12} className="hidden text-slate-600 sm:block" />
        </button>
      </div>
    </header>
  );
}
