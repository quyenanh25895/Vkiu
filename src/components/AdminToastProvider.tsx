"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, X } from "lucide-react";

export type AdminToastType = "success" | "error" | "info" | "loading";

interface AdminToastItem {
  id: number;
  type: AdminToastType;
  message: string;
}

interface AdminToastContextValue {
  notify: (opts: {
    type: AdminToastType;
    message: string;
    durationMs?: number;
  }) => number;
  dismiss: (id: number) => void;
}

const AdminToastContext = createContext<AdminToastContextValue | null>(null);

export function AdminToastProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<AdminToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (opts: { type: AdminToastType; message: string; durationMs?: number }) => {
      const id = nextIdRef.current++;
      setToasts((prev) => {
        // Giữ tối đa 3 thông báo cùng lúc để gọn màn hình
        const trimmed = prev.length >= 3 ? prev.slice(prev.length - 2) : prev;
        return [...trimmed, { id, type: opts.type, message: opts.message }];
      });

      // Ngay cả loading toast cũng có timeout an toàn 30s để không bao giờ bị kẹt vĩnh viễn
      const ms =
        opts.durationMs ??
        (opts.type === "loading"
          ? 30_000
          : opts.type === "error"
            ? 6_000
            : 4_000);
      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, ms);
      timersRef.current.set(id, timer);

      return id;
    },
    []
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const contextValue = useMemo(
    () => ({ notify, dismiss }),
    [notify, dismiss]
  );

  return (
    <AdminToastContext.Provider value={contextValue}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-label="Thông báo quản trị"
          className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-50 flex flex-col gap-2 sm:left-auto sm:right-5 sm:bottom-5 sm:w-96"
        >
          {toasts.map((toast) => {
            const isError = toast.type === "error";
            const isLoading = toast.type === "loading";
            const isInfo = toast.type === "info";

            const styleClass = isError
              ? "border-red-300 bg-red-50 text-red-900"
              : isLoading
                ? "border-[#D3C5AE] bg-[#FFFDF9] text-[#1C1917]"
                : isInfo
                  ? "border-amber-300 bg-amber-50 text-amber-950"
                  : "border-[#244F44]/35 bg-[#EDF5F2] text-[#1B3D34]";

            return (
              <div
                key={toast.id}
                role={isError ? "alert" : "status"}
                aria-live={isError ? "assertive" : "polite"}
                className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-lg sm:text-sm ${styleClass}`}
              >
                {isLoading ? (
                  <Loader2
                    className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#8F2D22]"
                    aria-hidden="true"
                  />
                ) : isError ? (
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                ) : isInfo ? (
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Đóng thông báo"
                  className="shrink-0 rounded-md p-0.5 opacity-60 transition-opacity hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </AdminToastContext.Provider>
  );
}

export function useAdminToast(): AdminToastContextValue {
  const ctx = useContext(AdminToastContext);
  if (!ctx) {
    return {
      notify: () => 0,
      dismiss: () => {},
    };
  }
  return ctx;
}
