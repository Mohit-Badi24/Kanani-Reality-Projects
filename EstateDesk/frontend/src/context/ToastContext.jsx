import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircleIcon, CloseIcon } from '../components/Icons';
import { ToastContext } from './toastContextValue';

const VARIANT_CLASSES = {
  success: 'border-[#C6DACB] bg-white text-[#16181A]',
  error: 'border-red-200 bg-white text-[#16181A]',
  info: 'border-[#EAD9B4] bg-white text-[#16181A]',
};

const ICON_BADGE_CLASSES = {
  success: 'bg-emerald-50 text-[#1F6E4A]',
  error: 'bg-red-50 text-[#B42318]',
  info: 'bg-[#F6EFE0] text-[#99732C]',
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ title, message, type = 'info', durationMs = 4200 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);

      if (durationMs > 0) {
        const timer = setTimeout(() => dismiss(id), durationMs);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
        aria-live="polite"
        aria-atomic="true"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-[0_12px_32px_-8px_rgba(22,24,26,0.18)] transition ${
              VARIANT_CLASSES[toast.type] || VARIANT_CLASSES.info
            }`}
          >
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                ICON_BADGE_CLASSES[toast.type] || ICON_BADGE_CLASSES.info
              }`}
            >
              <CheckCircleIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="text-sm font-semibold text-[#16181A]">{toast.title}</p>
              )}
              {toast.message && (
                <p className="mt-0.5 text-xs leading-relaxed text-[#5A5D62]">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-[#78756E] transition hover:bg-[#F5F2EB] hover:text-[#16181A]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
