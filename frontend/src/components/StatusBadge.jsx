const TONE_MAP = {
  success: "bg-success-container text-on-success-container border-success/20",
  primary: "bg-primary-container text-on-primary-container border-primary/30",
  secondary:
    "bg-secondary-container text-on-secondary-container border-secondary/20",
  warning: "bg-warning-container text-on-warning-container border-warning/20",
  danger: "bg-danger-container text-on-danger-container border-danger/20",
  neutral: "bg-surface-elevated text-on-surface-variant border-outline",
};

export default function StatusBadge({
  children,
  tone = "neutral",
  mono = false,
  className = "",
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
        mono ? "font-mono" : "font-label"
      } ${TONE_MAP[tone] || TONE_MAP.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
