export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <div className="bg-surface-card border border-outline rounded-lg p-8 text-center flex flex-col items-center justify-center gap-3">
      {Icon && (
        <div className="w-12 h-12 rounded-lg bg-surface-elevated border border-outline flex items-center justify-center text-secondary">
          <Icon size={22} aria-hidden="true" />
        </div>
      )}
      <div className="max-w-md flex flex-col gap-1">
        <h3 className="font-headline text-[17px] font-semibold text-on-surface">
          {title}
        </h3>
        {description && (
          <p className="font-body text-[13px] text-on-surface-variant">
            {description}
          </p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-4 py-2 rounded bg-primary text-on-primary font-label text-[13px] font-semibold hover:opacity-90 transition-opacity"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
