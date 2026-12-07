"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { reportClientError } from "@/lib/error-reporter";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error, { source: "app-error-boundary" });
  }, [error]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="editorial-card w-full max-w-lg overflow-hidden rounded-3xl">
        <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
        <div className="p-7 text-center sm:p-9">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-[#8F2D22]">
            <AlertTriangle className="h-6 w-6" />
          </span>

          <h1 className="font-display mt-4 text-2xl font-bold text-[#1C1917]">
            Trang gặp sự cố tạm thời
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            Xin lỗi vì sự bất tiện này. Nếu bạn đang làm bài tập, nội dung đã được tự động lưu tạm trên máy — hãy bấm thử tải lại trang.
          </p>

          {error.digest && (
            <p className="mt-3 font-mono text-[11px] text-[#78716C]">
              Mã tham chiếu: {error.digest}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#8F2D22] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#732219]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Thử tải lại</span>
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-5 py-2.5 text-sm font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
            >
              <Home className="h-4 w-4" />
              <span>Về trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
