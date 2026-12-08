"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useAdminToast } from "@/components/AdminToastProvider";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

export interface AdminActionResult {
  ok?: boolean;
  message?: string;
  error?: string;
}

interface AdminActionFormProps {
  action: (formData: FormData) => Promise<void | AdminActionResult>;
  successMessage: string;
  pendingMessage?: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  showInlineStatus?: boolean;
  onPendingChange?: (pending: boolean) => void;
  className?: string;
  children: React.ReactNode;
}

function getNextNavigationDigest(err: unknown): string | null {
  if (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    typeof (err as { digest?: unknown }).digest === "string"
  ) {
    const digest = (err as { digest: string }).digest;
    if (
      digest.startsWith("NEXT_REDIRECT") ||
      digest.startsWith("NEXT_NOT_FOUND")
    ) {
      return digest;
    }
  }
  return null;
}

export function AdminActionForm({
  action,
  successMessage,
  pendingMessage = "Đang lưu thay đổi...",
  confirmMessage,
  resetOnSuccess = false,
  showInlineStatus = false,
  onPendingChange,
  className,
  children,
}: AdminActionFormProps) {
  const { notify, dismiss } = useAdminToast();
  const [isPending, startTransition] = useTransition();
  const [inlineStatus, setInlineStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const submittingRef = useRef(false);
  const activeLoadingToastIdRef = useRef<number | null>(null);

  useEffect(() => {
    onPendingChange?.(isPending);
  }, [isPending, onPendingChange]);

  // Dọn loading toast nếu người dùng rời trang trước khi request hoàn tất
  useEffect(() => {
    return () => {
      if (activeLoadingToastIdRef.current !== null) {
        dismiss(activeLoadingToastIdRef.current);
        activeLoadingToastIdRef.current = null;
      }
    };
  }, [dismiss]);

  function clearLoadingToast() {
    if (activeLoadingToastIdRef.current !== null) {
      dismiss(activeLoadingToastIdRef.current);
      activeLoadingToastIdRef.current = null;
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || isPending) return;

    if (confirmMessage && !window.confirm(confirmMessage)) {
      return;
    }

    const formEl = e.currentTarget;
    const formData = new FormData(formEl);

    // Giữ lại giá trị nút submit được bấm (VD: nút name="goNext" value="1" ở TeacherGradingForm)
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name) {
      formData.append(submitter.name, submitter.value);
    } else if (submitter instanceof HTMLInputElement && submitter.name) {
      formData.append(submitter.name, submitter.value);
    }

    submittingRef.current = true;
    setInlineStatus(null);
    const loadingToastId = notify({
      type: "loading",
      message: pendingMessage,
    });
    activeLoadingToastIdRef.current = loadingToastId;

    startTransition(async () => {
      try {
        const result = await action(formData);
        clearLoadingToast();

        if (result && (result.ok === false || result.error)) {
          const errText =
            result.error || "Không thể lưu thay đổi. Vui lòng kiểm tra lại dữ liệu.";
          setInlineStatus({ type: "err", text: errText });
          notify({ type: "error", message: errText });
          return;
        }

        const okText = result?.message || successMessage;
        setInlineStatus({ type: "ok", text: okText });
        notify({ type: "success", message: okText });
        if (resetOnSuccess) {
          formEl.reset();
        }
      } catch (err) {
        clearLoadingToast();
        const digest = getNextNavigationDigest(err);
        if (digest) {
          // Chỉ hiện toast xanh khi redirect hợp lệ trong /quan-tri và không kèm ?error= (tránh báo thành công giả khi hết phiên về /dang-nhap)
          const targetUrl = digest.split(";")[2] ?? "";
          if (
            digest.startsWith("NEXT_REDIRECT") &&
            targetUrl.startsWith("/quan-tri") &&
            !targetUrl.includes("error=")
          ) {
            notify({ type: "success", message: successMessage });
          }
          throw err;
        }

        const errText = "Có lỗi xảy ra khi xử lý yêu cầu. Vui lòng thử lại.";
        setInlineStatus({ type: "err", text: errText });
        notify({ type: "error", message: errText });
      } finally {
        submittingRef.current = false;
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={isPending}
      className={`${className ?? ""} ${isPending ? "pointer-events-none opacity-75" : ""}`.trim()}
    >
      {children}

      {showInlineStatus && isPending && (
        <div
          role="status"
          className="col-span-full flex items-center gap-2 rounded-xl border border-[#D3C5AE] bg-[#FAF6EE] px-3.5 py-2 text-xs font-medium text-[#4A433C]"
        >
          <Loader2
            className="h-3.5 w-3.5 shrink-0 animate-spin text-[#8F2D22]"
            aria-hidden="true"
          />
          <span>{pendingMessage}</span>
        </div>
      )}

      {showInlineStatus && !isPending && inlineStatus && (
        <div
          role={inlineStatus.type === "err" ? "alert" : "status"}
          className={`col-span-full flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            inlineStatus.type === "ok"
              ? "border-[#244F44]/30 bg-[#EDF5F2] text-[#244F44]"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {inlineStatus.type === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{inlineStatus.text}</span>
        </div>
      )}
    </form>
  );
}
