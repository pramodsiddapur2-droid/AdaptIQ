import { ArrowDownRight, ArrowUpRight } from "lucide-react";

export default function MetricCard({ title, value, detail, change, icon: Icon, tone }) {
  const positive = change?.startsWith("+");
  return (
    <article className="glass-card rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
          <Icon size={17} strokeWidth={1.9} />
        </div>
        <span
          className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[9px] font-medium ${
            positive
              ? "bg-emerald-500/[0.08] text-emerald-300"
              : "bg-slate-500/[0.09] text-slate-400"
          }`}
        >
          {positive ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
          {change}
        </span>
      </div>
      <p className="mt-4 text-[10px] font-medium text-slate-500">{title}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <p className="text-[25px] font-semibold tracking-tight text-white sm:text-[28px]">
          {value}
        </p>
        <span className="text-[9px] text-slate-600">{detail}</span>
      </div>
    </article>
  );
}
