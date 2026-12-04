"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";

interface QuizRubricManagerProps {
  quizId: string;
  initialRubric: string;
}

export function QuizRubricManager({
  quizId,
  initialRubric,
}: QuizRubricManagerProps) {
  const [rubricText, setRubricText] = useState(initialRubric);
  const [savedRubric, setSavedRubric] = useState(initialRubric);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const hasSavedRubric = savedRubric.trim().length > 0;
  const isDirty = rubricText.trim() !== savedRubric.trim();

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(`/api/admin/quizzes/${quizId}/rubric`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc file barem.");
      } else {
        setRubricText(data.rubricText ?? "");
        setSavedRubric(data.rubricText ?? "");
        setNotice(
          `Đã trích xuất và lưu Barem từ "${file.name}" (${
            data.source === "gemini-ocr" ? "AI đọc ảnh/scan" : "đọc trực tiếp"
          }). Cô có thể rà soát và chỉnh sửa lại bên dưới nếu cần.`
        );
      }
    } catch {
      setError("Lỗi kết nối khi tải file barem. Vui lòng thử lại.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSaveText() {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("rubricText", rubricText);

      const res = await fetch(`/api/admin/quizzes/${quizId}/rubric`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu barem.");
      } else {
        setRubricText(data.rubricText ?? "");
        setSavedRubric(data.rubricText ?? "");
        setNotice(
          data.rubricText
            ? "Đã lưu Barem chấm cho đề này. AI sẽ bám sát barem này khi chấm sơ bộ!"
            : "Đã xóa nội dung Barem chung của đề."
        );
      }
    } catch {
      setError("Lỗi kết nối khi lưu barem.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="editorial-card rounded-2xl border-l-4 border-l-[#244F44] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#1C1917]">
            <Sparkles className="h-5 w-5 text-[#244F44]" aria-hidden="true" />
            Barem / Hướng dẫn chấm dùng cho AI Trợ giảng
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
            Tải lên file Word (<code>.docx</code>), PDF, Ảnh chụp barem hoặc dán trực tiếp biểu điểm.
            AI sẽ bám sát barem này để <strong>chấm nháp sơ bộ</strong> — giáo viên luôn xem lại, sửa điểm rồi mới duyệt công bố cho học sinh.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            hasSavedRubric
              ? "border border-[#244F44]/25 bg-[#EAF2EF] text-[#244F44]"
              : "border border-amber-300/60 bg-amber-50 text-amber-900"
          }`}
        >
          <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          {hasSavedRubric
            ? `Đã có Barem (${savedRubric.length.toLocaleString("vi-VN")} ký tự)`
            : "Chưa tải Barem"}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#244F44] px-4 py-2 text-xs font-semibold text-[#FFFDF9] transition-colors hover:bg-[#1B3D34]">
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Đang trích xuất Barem...
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Tải file Barem (Word / PDF / Ảnh / TXT)
            </>
          )}
          <input
            type="file"
            accept=".docx,.pdf,.txt,.md,image/*"
            disabled={uploading || saving}
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </label>

        <button
          type="button"
          onClick={() => void handleSaveText()}
          disabled={saving || uploading || !isDirty}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#8F2D22] px-4 py-2 text-xs font-semibold text-[#FFFDF9] transition-colors hover:bg-[#732219] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Đang lưu...
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Lưu chỉnh sửa Barem
            </>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#244F44]/25 bg-[#EAF2EF] px-3.5 py-2.5 text-xs text-[#244F44]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <div className="mt-3">
        <textarea
          rows={7}
          value={rubricText}
          onChange={(e) => setRubricText(e.target.value)}
          placeholder="Dán nội dung Hướng dẫn chấm / Barem chi tiết tại đây (VD: Câu 1 (0.5đ): Xác định đúng thể thơ tự do... Câu 2 (1.0đ): Nêu được 2 hình ảnh... Nghị luận văn học (4.0đ): Đảm bảo cấu trúc 0.25đ, Xác định đúng vấn đề 0.5đ, Triển khai luận điểm 2.5đ...)"
          className="w-full rounded-xl border border-[#D3C5AE] bg-[#FAF6EE] p-3.5 text-xs leading-relaxed text-[#1C1917] placeholder:text-[#8C837A] focus:border-[#244F44] focus:bg-[#FFFDF9] focus:outline-none sm:text-sm"
        />
      </div>
    </section>
  );
}
