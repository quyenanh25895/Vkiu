"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { parseBulkQuestionsText } from "@/lib/question-parser";
import { importQuestionsBulk } from "@/app/quan-tri/actions";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FileUp,
  Loader2,
  Sparkles,
} from "lucide-react";

const SAMPLE_TEXT = `Câu 1: Tác phẩm "Truyện Kiều" của Nguyễn Du được viết bằng thể thơ nào?
A. Thơ thất ngôn bát cú Đường luật
B. Thơ lục bát
C. Thơ song thất lục bát
D. Thơ tự do
Đáp án: B
Lời giải: Truyện Kiều gồm 3.254 câu thơ lục bát — thể thơ truyền thống đặc sắc của dân tộc Việt Nam.

Câu 2: Trong bài thơ "Sóng" (Xuân Quỳnh), hai hình tượng song hành xuyên suốt tác phẩm là gì?
A. Sóng và Em
B. Biển và Thuyền
C. Trăng và Nước
D. Hoa và Gió
Đáp án: A
Lời giải: Hình tượng "sóng" và "em" tuy hai mà một, lúc phân đôi để soi chiếu, lúc hòa nhập làm một để diễn tả khát vọng tình yêu.`;

export function BulkQuestionImporter({ quizId }: { quizId: string }) {
  const [rawText, setRawText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => parseBulkQuestionsText(rawText), [rawText]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setExtracting(true);
    setStatusMsg(null);

    try {
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/admin/extract-questions", {
        method: "POST",
        body: fd,
      });
      let data: { error?: string; text?: string } = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (!res.ok) {
        const fallbackMsg =
          res.status === 413
            ? "Tệp tin vượt giới hạn tải lên (~4.5 MB trên máy chủ Vercel). Hãy nén nhẹ ảnh/PDF hoặc chuyển sang file Word (.docx)."
            : res.status === 504
              ? "AI xử lý quá thời gian chờ. Hãy thử lại hoặc chia nhỏ file đề."
              : "Không thể đọc tệp tin.";
        setStatusMsg({ type: "err", text: data.error || fallbackMsg });
      } else if (typeof data.text !== "string" || !data.text.trim()) {
        setStatusMsg({
          type: "err",
          text: "Không nhận được nội dung câu hỏi hợp lệ từ máy chủ. Vui lòng thử lại.",
        });
      } else {
        const extracted = data.text;
        setRawText((prev) =>
          prev.trim() ? `${prev.trim()}\n\n${extracted}` : extracted
        );
        setStatusMsg({
          type: "ok",
          text: `Đã trích xuất nội dung từ "${file.name}". Hãy rà soát nhanh bên dưới rồi bấm Lưu vào đề.`,
        });
      }
    } catch {
      setStatusMsg({ type: "err", text: "Lỗi kết nối khi tải tệp tin lên." });
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleImport() {
    if (parsed.questions.length === 0) return;
    setStatusMsg(null);
    startTransition(async () => {
      const res = await importQuestionsBulk(quizId, rawText);
      if (res.error) {
        setStatusMsg({ type: "err", text: res.error });
      } else {
        setStatusMsg({
          type: "ok",
          text: `Đã lưu thành công ${res.insertedCount} câu hỏi vào đề!`,
        });
        setRawText("");
      }
    });
  }

  return (
    <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <ClipboardPaste className="h-5 w-5 text-[#9B3B2E]" />
            Nhập nhanh hàng loạt (Word / PDF / Ảnh / Copy-Paste)
          </h2>
          <p className="mt-1 text-xs text-[#6B635B]">
            Tải lên file <strong>.docx, .pdf, .txt, ảnh chụp đề (.jpg/.png)</strong> hoặc dán trực tiếp theo định dạng <code>Câu 1: ... A. B. C. D. Đáp án: X</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.pdf,.txt,.md,image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={extracting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F5D50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#244A3F] disabled:opacity-60"
          >
            {extracting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang đọc file...
              </>
            ) : (
              <>
                <FileUp className="h-3.5 w-3.5" /> Tải Word / PDF / Ảnh
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setRawText(SAMPLE_TEXT)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4C8B8] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F3ECE1]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#9B3B2E]" />
            Chèn ví dụ mẫu
          </button>
        </div>
      </div>

      <textarea
        rows={8}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder={`Câu 1: Nội dung câu hỏi...\nA. Lựa chọn A\nB. Lựa chọn B\nC. Lựa chọn C\nD. Lựa chọn D\nĐáp án: B\nLời giải: Giải thích chi tiết (tùy chọn)`}
        className="mt-3 w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] p-3 font-mono text-xs text-[#1F2421] focus:border-[#9B3B2E] focus:bg-white focus:outline-none"
      />

      {/* Xem trước kết quả phân tích */}
      {(parsed.questions.length > 0 || parsed.errors.length > 0) && (
        <div className="mt-3 space-y-2 rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-semibold text-[#2F5D50]">
              <CheckCircle2 className="h-4 w-4" />
              Nhận diện hợp lệ: {parsed.questions.length} câu
            </span>
            {parsed.errors.length > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                <AlertCircle className="h-4 w-4" />
                Lỗi định dạng: {parsed.errors.length} khối
              </span>
            )}
          </div>

          {parsed.errors.length > 0 && (
            <ul className="list-disc pl-5 text-red-700">
              {parsed.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}

          {parsed.questions.length > 0 && (
            <div className="max-h-44 space-y-1.5 overflow-y-auto pt-1">
              {parsed.passageMarkdown && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <strong>Ngữ liệu đọc hiểu tự nhận diện:</strong>{" "}
                  {parsed.passageMarkdown.slice(0, 100)}...
                </div>
              )}
              {parsed.questions.map((q, idx) => {
                const prevSec =
                  idx > 0 ? parsed.questions[idx - 1].sectionTitle.trim() : "";
                const curSec = q.sectionTitle.trim();
                const showSec = Boolean(curSec) && curSec !== prevSec;
                return (
                  <div key={idx} className="space-y-1">
                    {showSec && (
                      <div className="rounded-lg bg-[#FAF3E9] px-3 py-1 text-[11px] font-bold text-[#9B3B2E]">
                        {curSec}
                      </div>
                    )}
                    <div className="rounded-lg border border-[#E8E1D5] bg-white px-3 py-2 text-xs text-[#3A332C]">
                      <span className="font-bold text-[#9B3B2E]">Câu {idx + 1}:</span>{" "}
                      {q.contentMarkdown.slice(0, 100)}
                      {q.contentMarkdown.length > 100 ? "..." : ""}{" "}
                      {q.questionType === "MCQ" ? (
                        <span className="ml-1 rounded bg-[#EDF5F2] px-1.5 py-0.5 font-bold text-[#2F5D50]">
                          Trắc nghiệm • ĐA: {q.correctOption}
                        </span>
                      ) : (
                        <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900">
                          Tự luận ({q.maxScore}đ)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {statusMsg && (
        <p
          role="status"
          className={`mt-3 rounded-xl px-3.5 py-2 text-xs font-medium ${
            statusMsg.type === "ok"
              ? "border border-[#2F5D50]/30 bg-[#EDF5F2] text-[#2F5D50]"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {statusMsg.text}
        </p>
      )}

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          disabled={isPending || parsed.questions.length === 0}
          onClick={handleImport}
          className="inline-flex items-center gap-2 rounded-xl bg-[#9B3B2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23] disabled:opacity-50"
        >
          {isPending
            ? "Đang lưu hàng loạt..."
            : `Lưu ${parsed.questions.length} câu hỏi vào đề`}
        </button>
      </div>
    </section>
  );
}
