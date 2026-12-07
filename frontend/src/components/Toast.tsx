interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-50 bg-dark-inverse-surface text-dark-inverse-on-surface px-gutter-lg py-gutter-sm rounded-md border border-dark-outline-variant flex items-center gap-gutter-sm"
    >
      <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
        check_circle
      </span>
      <span className="font-label text-label-lg">{message}</span>
    </div>
  );
}
