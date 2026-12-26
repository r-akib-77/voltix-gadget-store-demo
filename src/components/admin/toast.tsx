"use client";

import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastApi {
  success(message: string): void;
  error(message: string): void;
  info(message: string): void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONE_STYLES: Record<ToastTone, { border: string; fg: string; icon: ReactNode }> = {
  success: {
    border: "color-mix(in srgb, #22c55e 45%, transparent)",
    fg: "#86efac",
    icon: <CheckCircle2 size={16} aria-hidden />,
  },
  error: {
    border: "color-mix(in srgb, #ef4444 45%, transparent)",
    fg: "#fca5a5",
    icon: <AlertTriangle size={16} aria-hidden />,
  },
  info: {
    border: "color-mix(in srgb, #475569 80%, transparent)",
    fg: "#cbd5e1",
    icon: <Info size={16} aria-hidden />,
  },
};

/** Minimal toast stack for the admin console (top-right, auto-dismissing). */
export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++;
      setItems((current) => [...current.slice(-3), { id, tone, message }]);
      window.setTimeout(() => {
        setItems((current) => current.filter((item) => item.id !== id));
      }, 5000);
    },
    []
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push("success", message),
      error: (message) => push("error", message),
      info: (message) => push("info", message),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 top-4 z-[90] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {items.map((item) => {
          const tone = TONE_STYLES[item.tone];
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm shadow-lg"
              style={{
                borderColor: tone.border,
                background: "var(--adm-surface)",
                color: "var(--adm-fg)",
              }}
            >
              <span className="mt-0.5 shrink-0" style={{ color: tone.fg }}>
                {tone.icon}
              </span>
              <p className="min-w-0 flex-1 leading-snug">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="adm-btn adm-btn--ghost adm-btn--sm -mr-1 -mt-1 min-h-0 px-1.5 py-1"
                aria-label="Dismiss notification"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useAdminToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useAdminToast must be used inside AdminToastProvider");
  return context;
}
