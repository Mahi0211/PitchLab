interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-enter fixed bottom-6 right-6 z-50 liquid-glass-emerald text-white px-4 py-2.5 rounded-full flex items-center gap-2 shadow-[0_12px_32px_rgba(0,0,0,0.7)]"
    >
      <span className="material-symbols-outlined text-[18px] text-dark-primary" aria-hidden="true">
        check_circle
      </span>
      <span className="font-label text-[13px] font-medium">{message}</span>
    </div>
  );
}
