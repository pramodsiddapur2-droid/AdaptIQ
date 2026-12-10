import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  BookOpenCheck,
  BrainCircuit,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Cloud,
  Database,
  Flame,
  Layers3,
  Network,
  Play,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Workflow,
} from "lucide-react";
import MetricCard from "../../components/MetricCard.jsx";
import {
  demoMetrics,
  learningStrategy,
  learningTracks,
  weeklyActivity,
} from "./demoData.js";

const iconMap = {
  BadgeCheck,
  BookOpenCheck,
  Clock3,
  Flame,
  Layers3,
  Workflow,
  ShieldCheck,
  Database,
  Network,
  Cloud,
};

function SectionTitle({ title, action }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 className="text-[15px] font-semibold tracking-tight text-slate-100 sm:text-[16px]">
        {title}
      </h2>
      {action && (
        <button className="flex shrink-0 items-center gap-1 text-[10px] text-slate-500 transition hover:text-violet-300">
          {action} <ArrowRight size={12} />
        </button>
      )}
    </div>
  );
}

function WeeklyActivity() {
  const maxHours = Math.max(...weeklyActivity.map((item) => item.hours));
  return (
    <section className="glass-card rounded-2xl p-4 sm:p-5">
      <SectionTitle title="Your learning activity" action="View insights" />
      <div className="mb-4 flex items-end gap-2">
        <span className="text-[25px] font-semibold tracking-tight text-white">12.5</span>
        <span className="pb-1 text-[10px] text-slate-500">hours this week</span>
        <span className="mb-1 ml-auto flex items-center gap-1 text-[9px] text-emerald-300">
          <TrendingUp size={12} /> 18% vs last week
        </span>
      </div>
      <div className="flex h-[104px] items-end justify-between gap-2 border-b border-white/[0.05] px-1">
        {weeklyActivity.map(({ day, hours }) => (
          <div
            key={day}
            className="flex h-full flex-1 flex-col items-center justify-end gap-2"
          >
            <div className="flex h-[78px] w-full items-end justify-center">
              <div
                className={`w-full max-w-[25px] rounded-t-md transition-all ${
                  day === "Sat"
                    ? "bg-gradient-to-t from-violet-700 to-violet-400"
                    : "bg-violet-500/[0.36] hover:bg-violet-400/60"
                }`}
                style={{ height: `${Math.max(11, (hours / maxHours) * 100)}%` }}
                title={`${hours} learning hours`}
              />
            </div>
            <span className="pb-2 text-[8px] text-slate-600">{day}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[9px] text-slate-600">
        Demo data · Weekly learning activity
      </p>
    </section>
  );
}

function LearningTracks() {
  return (
    <section className="glass-card rounded-2xl p-4 sm:p-5">
      <SectionTitle title="Your learning paths" action="See all paths" />
      <div className="space-y-1">
        {learningTracks.map((track) => {
          const Icon = iconMap[track.icon];
          return (
            <div
              key={track.title}
              className="group flex items-center gap-3 border-b border-white/[0.045] py-3 last:border-0 last:pb-0"
            >
              <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-slate-400 sm:flex">
                <Icon size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-[11px] font-medium text-slate-200">
                    {track.title}
                  </p>
                  <span className="rounded px-1.5 py-0.5 text-[7px] font-semibold tracking-wide text-slate-500 ring-1 ring-inset ring-white/[0.08]">
                    {track.category}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className={`h-full rounded-full ${track.color}`}
                      style={{ width: `${track.progress}%` }}
                    />
                  </div>
                  <span className="w-7 text-right text-[9px] text-slate-500">
                    {track.progress}%
                  </span>
                </div>
                <p className="mt-1.5 text-[9px] text-slate-600">
                  Up next: <span className="text-slate-400">{track.next}</span>
                </p>
              </div>
              <span className="hidden text-[8px] text-slate-600 xl:block">
                {track.eta}
              </span>
              <ChevronRight
                size={14}
                className="shrink-0 text-slate-700 transition group-hover:translate-x-0.5 group-hover:text-violet-300"
              />
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[9px] text-slate-600">
        Demo data · Learning paths are not generated yet
      </p>
    </section>
  );
}

function StrategyCard() {
  return (
    <section className="glass-card rounded-2xl p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/[0.13] text-violet-300">
          <BrainCircuit size={16} />
        </span>
        <div>
          <p className="text-[12px] font-semibold text-slate-100">Learning strategy</p>
          <p className="text-[9px] text-slate-600">Demo preview · Not AI-generated</p>
        </div>
      </div>
      <div className="space-y-3">
        {learningStrategy.map((step, index) => {
          const Icon = iconMap[step.icon];
          return (
            <div key={step.label} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg ${step.tone}`}
                >
                  <Icon size={14} />
                </span>
                {index < learningStrategy.length - 1 && (
                  <span className="my-1 h-full min-h-3 w-px bg-white/[0.07]" />
                )}
              </div>
              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[10px] font-medium text-slate-200">{step.label}</p>
                  <span className="text-[7px] font-semibold tracking-[0.08em] text-slate-600">
                    {step.badge}
                  </span>
                </div>
                <p className="mt-1 text-[9px] leading-relaxed text-slate-600">
                  {step.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function InsightCard() {
  return (
    <section className="glass-card rounded-2xl p-4 sm:p-5">
      <SectionTitle title="Learning insights" />
      <div className="flex items-center gap-4 rounded-xl bg-white/[0.025] p-3">
        <div
          className="progress-ring relative flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full"
          style={{ "--progress": "82%" }}
          aria-label="Demo focus score: 82 percent"
        >
          <div className="absolute inset-[5px] flex flex-col items-center justify-center rounded-full bg-[#17151f]">
            <span className="text-[15px] font-semibold text-white">82</span>
            <span className="text-[7px] uppercase tracking-wide text-slate-500">
              focus
            </span>
          </div>
        </div>
        <div>
          <p className="text-[10px] font-medium text-slate-200">
            Strong focus this week
          </p>
          <p className="mt-1 text-[9px] leading-relaxed text-slate-600">
            Your demo activity is most consistent on weekday evenings.
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-violet-400/[0.1] bg-violet-400/[0.045] p-3">
        <Sparkles size={14} className="mt-0.5 shrink-0 text-violet-300" />
        <div>
          <p className="text-[9px] font-medium text-violet-100">Suggested next step</p>
          <p className="mt-1 text-[9px] leading-relaxed text-slate-500">
            Review database indexing before beginning query optimization.
          </p>
        </div>
      </div>
      <p className="mt-3 text-[9px] text-slate-600">
        Illustrative insight · Based on demo data
      </p>
    </section>
  );
}

export default function Dashboard({ onNotice }) {
  const metricIcons = { Clock3, BookOpenCheck, BadgeCheck, Flame };
  return (
    <main className="dashboard-scrollbar mx-auto max-w-[1500px] px-4 pb-10 pt-6 sm:px-7 sm:pt-8 lg:px-9">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] text-slate-500">Thursday, December 10, 2026</p>
          <h1 className="mt-1 text-[23px] font-semibold tracking-tight text-white sm:text-[27px]">
            Good morning, Jordan <span className="text-amber-300">✦</span>
          </h1>
          <p className="mt-1 text-[11px] text-slate-500">
            Your learning journey is moving forward. Here&apos;s your snapshot.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/[0.13] bg-amber-300/[0.05] px-2.5 py-1.5 text-[9px] font-medium text-amber-200/80">
          <Sparkles size={11} /> Demo data
        </span>
      </div>

      <section className="hero-glow relative mb-5 overflow-hidden rounded-[20px] border border-violet-200/[0.1] px-5 py-5 sm:px-7 sm:py-6">
        <div className="relative z-10 max-w-[540px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-black/[0.13] px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[0.13em] text-violet-100/80">
            <Sparkles size={10} /> Your adaptive learning workspace
          </span>
          <h2 className="mt-3 max-w-[440px] text-[21px] font-semibold leading-[1.2] tracking-tight text-white sm:text-[26px]">
            Turn your learning goals into a clear path forward.
          </h2>
          <p className="mt-2 max-w-[410px] text-[10px] leading-relaxed text-violet-100/65 sm:text-[11px]">
            Organize your resources, focus on what matters, and make progress at your pace.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-[10px] font-semibold text-[#2a1a48] shadow-lg shadow-black/15 transition hover:bg-violet-50"
              onClick={() =>
                onNotice("Your learning roadmap will be available in a later stage.")
              }
            >
              <Play size={12} fill="currentColor" /> Explore my roadmap
            </button>
            <span className="inline-flex items-center gap-1.5 px-2 text-[9px] text-violet-100/65">
              <Target size={12} /> 3 learning paths in progress
            </span>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-7 -top-10 hidden h-64 w-64 items-center justify-center lg:flex">
          <div className="absolute h-48 w-48 rounded-full border border-white/[0.09]" />
          <div className="absolute h-36 w-36 rounded-full border border-white/[0.11]" />
          <div className="absolute h-24 w-24 rounded-full border border-white/[0.13]" />
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/[0.12] text-violet-100 shadow-2xl shadow-black/20 backdrop-blur-sm">
            <BrainCircuit size={25} />
          </div>
          <div className="absolute right-[188px] top-[35px] flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.13] bg-[#443167] text-violet-100">
            <BookOpen size={14} />
          </div>
          <div className="absolute bottom-[35px] right-[46px] flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.13] bg-[#443167] text-violet-100">
            <CalendarDays size={14} />
          </div>
          <div className="absolute left-[18px] top-[110px] flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.13] bg-[#443167] text-violet-100">
            <Check size={14} />
          </div>
        </div>
      </section>

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {demoMetrics.map((metric) => (
          <MetricCard
            key={metric.title}
            {...metric}
            icon={metricIcons[metric.icon]}
          />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.8fr)]">
        <div className="space-y-4">
          <WeeklyActivity />
          <LearningTracks />
        </div>
        <div className="space-y-4">
          <StrategyCard />
          <InsightCard />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-white/[0.05] pt-4 text-[9px] text-slate-700">
        <span>AdaptIQ · Round 2 demo prototype</span>
        <span className="inline-flex items-center gap-1">
          <Sparkles size={10} /> Demo content is illustrative
        </span>
      </div>
    </main>
  );
}
