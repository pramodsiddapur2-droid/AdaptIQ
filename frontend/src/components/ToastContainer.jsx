import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

const TYPE_STYLES = {
  success: {
    container: "border-success/60 bg-surface-elevated text-on-surface",
    icon: CheckCircle2,
    iconColor: "text-success",
  },
  error: {
    container: "border-danger/60 bg-surface-elevated text-on-surface",
    icon: XCircle,
    iconColor: "text-danger",
  },
  warning: {
    container: "border-warning/60 bg-surface-elevated text-on-surface",
    icon: AlertTriangle,
    iconColor: "text-warning",
  },
  info: {
    container: "border-primary/70 bg-surface-elevated text-on-surface",
    icon: Info,
    iconColor: "text-primary",
  },
};

export default function ToastContainer() {
  const { toasts, dismissToast } = useWorkspace();

  if (toasts.length === 0) return null;

  return (
    <div
      className="toast-container fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style = TYPE_STYLES[toast.type] || TYPE_STYLES.info;
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`rounded-lg border px-4 py-3 shadow-2xl flex items-start gap-3 ${style.container}`}
          >
            <Icon
              size={18}
              className={`shrink-0 mt-0.5 ${style.iconColor}`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="font-title text-[13px] font-semibold text-on-surface">
                  {toast.title}
                </p>
              )}
              {toast.message && (
                <p className="font-body text-[12px] text-on-surface-variant mt-0.5 break-words">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-on-surface-variant hover:text-on-surface p-0.5"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
