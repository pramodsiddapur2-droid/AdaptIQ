import {
  Activity,
  BookOpen,
  Boxes,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  CircleHelp,
  Command,
  FileStack,
  GitBranch,
  LayoutDashboard,
  Sparkles,
} from "lucide-react";

const navigation = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "library", label: "Document Library", icon: FileStack, badge: "Soon" },
  { id: "pipeline", label: "Processing Pipeline", icon: GitBranch, badge: "Soon" },
  { id: "graph", label: "Knowledge Graph", icon: Boxes, badge: "Soon" },
  { id: "roadmap", label: "Learning Roadmap", icon: BookOpen, badge: "Soon" },
  { id: "schedule", label: "My Schedule", icon: CalendarDays, badge: "Soon" },
  {
    id: "progress",
    label: "Progress & Analytics",
    icon: ChartNoAxesCombined,
    badge: "Soon",
  },
];

export default function Sidebar({ isOpen, onNavigate, onClose }) {
  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col border-r border-white/[0.06] bg-[#0d0c13] px-4 transition-transform duration-300 lg:translate-x-0 ${
        isOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="flex h-[76px] items-center justify-between border-b border-white/[0.06] px-2">
        <a href="#" className="flex items-center gap-3" aria-label="AdaptIQ home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500 text-white shadow-lg shadow-violet-950/50">
            <Command size={19} strokeWidth={2.2} />
          </span>
          <span>
            <span className="block text-[17px] font-semibold tracking-tight text-white">
              Adapt<span className="text-violet-300">IQ</span>
            </span>
            <span className="block text-[9px] font-semibold uppercase tracking-[0.19em] text-slate-500">
              Learning workspace
            </span>
          </span>
        </a>
        <button
          aria-label="Close navigation menu"
          className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white lg:hidden"
          onClick={onClose}
        >
          <ChevronLeft size={18} />
        </button>
      </div>

      <div className="px-2 pt-7 pb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
        Workspace
      </div>
      <nav aria-label="Main navigation" className="space-y-1">
        {navigation.map(({ id, label, icon: Icon, badge }) => {
          const active = id === "dashboard";
          return (
            <button
              key={id}
              aria-current={active ? "page" : undefined}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-[10px] text-left text-[12px] transition ${
                active
                  ? "bg-violet-500/[0.16] font-medium text-violet-200 ring-1 ring-inset ring-violet-400/[0.16]"
                  : "text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"
              }`}
              onClick={() => onNavigate(id)}
            >
              <Icon
                size={16}
                strokeWidth={active ? 2 : 1.8}
                className={
                  active
                    ? "text-violet-300"
                    : "text-slate-600 group-hover:text-slate-300"
                }
              />
              <span className="flex-1">{label}</span>
              {badge && (
                <span className="rounded-md border border-white/[0.06] px-1.5 py-0.5 text-[8px] uppercase tracking-wide text-slate-600">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto pb-4">
        <div className="mb-4 rounded-2xl border border-violet-400/[0.12] bg-gradient-to-br from-violet-500/[0.12] to-fuchsia-500/[0.04] p-3.5">
          <div className="mb-2 flex items-center gap-2 text-violet-200">
            <Sparkles size={14} />
            <span className="text-[11px] font-medium">Made for your growth</span>
          </div>
          <p className="text-[10px] leading-[1.65] text-slate-500">
            Your learning workspace, organized around your goals and time.
          </p>
        </div>
        <button
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[11px] text-slate-500 transition hover:bg-white/[0.04] hover:text-slate-200"
          onClick={() => onNavigate("help")}
        >
          <CircleHelp size={15} />
          Help & feedback
        </button>
        <div className="mt-3 flex items-center gap-3 border-t border-white/[0.06] px-2 pt-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-400 to-violet-600 text-[10px] font-semibold text-white">
            JD
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium text-slate-200">Jordan Davis</p>
            <p className="truncate text-[9px] text-slate-600">Demo learner</p>
          </div>
          <Activity size={14} className="text-slate-700" />
        </div>
      </div>
    </aside>
  );
}
