"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from "lucide-react";

interface PendingAttemptItem {
  id: string;
  studentName: string;
}

export function BatchAiGradeButton({
  pendingAttempts,
}: {
  pendingAttempts: PendingAttemptItem[];
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; name: string } | null>(
    null
  );
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (pendingAttempts.length === 0) return null;

  async function handleBatchRun() {
    if (
      !window.confirm(
        `Chạy AI chấm nháp theo Barem cho ${pendingAttempts.length} bài đang chờ chấm?\n\nLưu ý: AI chỉ tạo bản nháp nội bộ để cô xem lại — điểm KHÔNG tự công bố cho học sinh.`
      )
    ) {
      return;
    }

    setRunning(true);
    setError(null);
    setSummary(null);

    let okCount = 0;
    const failedNames: string[] = [];
    let fatalError: string | null = null;

    for (let i = 0; i < pendingAttempts.length; i++) {
      const item = pendingAttempts[i];
      setProgress({
        current: i + 1,
        total: pendingAttempts.length,
        name: item.studentName,
      });

      try {
        const res = await fetch(`/api/admin/attempts/${item.id}/ai-grade`, {
          method: "POST",
        });
        if (res.ok) {
          okCount += 1;
        } else {
          let errMsg = "";
          try {
            const body = (await res.json()) as { error?: string };
            errMsg = body.error || "";
          } catch {
            errMsg = "";
          }
          // Dừng sớm nếu lỗi cấu hình / hết quyền truy cập (401/403/422 thiếu API key)
          if (res.status === 401 || res.status === 403 || (res.status === 422 && errMsg.includes("GEMINI_API_KEY"))) {
            fatalError = errMsg || "Không có quyền hoặc thiếu cấu hình GEMINI_API_KEY.";
            break;
          }
          failedNames.push(errMsg ? `${item.studentName} (${errMsg})` : item.studentName);
        }
      } catch {
        failedNames.push(item.studentName);
      }

      // Nghỉ nhẹ 2.5s giữa các bài để tránh chạm giới hạn lượt/phút (RPM) của Gemini gói Free
      if (i < pendingAttempts.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 2_500));
      }
    }

    setRunning(false);
    setProgress(null);

    if (okCount > 0) {
      setSummary(
        `AI đã chấm nháp xong ${okCount}/${pendingAttempts.length} bài (chưa công bố điểm). Cô bấm "Chấm ngay" để duyệt từng bài!`
      );
      router.refresh();
    }
    if (fatalError) {
      setError(fatalError);
    } else if (failedNames.length > 0) {
      setError(`Chưa chấm được ${failedNames.length} bài: ${failedNames.join("; ")}.`);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void handleBatchRun()}
        disabled={running}
        className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl bg-[#244F44] px-4 py-2 text-xs font-semibold text-[#FFFDF9] shadow-xs transition-colors hover:bg-[#1B3D34] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {running && progress ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Đang chấm nháp {progress.current}/{progress.total}: {progress.name}...
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI chấm nháp các bài chưa có nháp ({pendingAttempts.length})
          </>
        )}
      </button>

      {summary && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-[#244F44]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{summary}</span>
        </p>
      )}
      {error && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
