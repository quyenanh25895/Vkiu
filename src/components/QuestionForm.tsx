"use client";

import { useState } from "react";
import { createQuestion } from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { FileText, ListChecks, Plus } from "lucide-react";

export function QuestionForm({
  quizId,
  defaultType = "ESSAY",
}: {
  quizId: string;
  defaultType?: "MCQ" | "ESSAY";
}) {
  const [questionType, setQuestionType] = useState<"MCQ" | "ESSAY">(defaultType);

  return (
    <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-literary text-lg font-bold text-[#1F2421]">
          Soạn câu hỏi mới
        </h2>

        <div className="grid w-full grid-cols-1 gap-1 rounded-xl border border-[#E4DBCE] bg-[#FAF7F2] p-1 text-xs font-semibold min-[380px]:grid-cols-2 sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setQuestionType("ESSAY")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
              questionType === "ESSAY"
                ? "bg-[#9B3B2E] text-white"
                : "text-[#544C44] hover:text-[#1F2421]"
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            Tự luận / Đọc hiểu
          </button>
          <button
            type="button"
            onClick={() => setQuestionType("MCQ")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
              questionType === "MCQ"
                ? "bg-[#2F5D50] text-white"
                : "text-[#544C44] hover:text-[#1F2421]"
            }`}
          >
            <ListChecks className="h-3.5 w-3.5 shrink-0" />
            Trắc nghiệm (A-D)
          </button>
        </div>
      </div>

      <AdminActionForm
        action={createQuestion}
        successMessage="Đã thêm câu hỏi mới vào đề!"
        pendingMessage="Đang lưu câu hỏi..."
        resetOnSuccess
        showInlineStatus
        className="mt-4 space-y-3"
      >
        <input type="hidden" name="quizId" value={quizId} />
        <input type="hidden" name="questionType" value={questionType} />

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="min-w-0 sm:col-span-3">
            <label className="block text-xs font-semibold text-[#4A433C]">
              Nội dung câu hỏi (hỗ trợ Markdown: *in nghiêng*, **in đậm**) *
            </label>
            <textarea
              name="contentMarkdown"
              required
              rows={3}
              placeholder={
                questionType === "ESSAY"
                  ? "Ví dụ: Chỉ ra và nêu tác dụng của biện pháp tu từ trong hai câu thơ cuối..."
                  : "Nhập đề câu hỏi trắc nghiệm..."
              }
              className="mt-1 w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-[#4A433C]">
              Điểm tối đa *
            </label>
            <input
              name="maxScore"
              type="number"
              step="0.25"
              min="0.25"
              max="10"
              defaultValue={questionType === "ESSAY" ? 1 : 0.5}
              className="mt-1 w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm font-semibold"
            />
            <p className="mt-1 text-[11px] text-[#8C837A]">
              VD: 0.5, 1.0, 2.0, 5.0
            </p>
          </div>
        </div>

        <input
          name="imageUrl"
          type="url"
          placeholder="Link ảnh minh họa (tùy chọn)"
          className="w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
        />

        {questionType === "MCQ" && (
          <>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                name="optionA"
                required
                placeholder="Đáp án A *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
              <input
                name="optionB"
                required
                placeholder="Đáp án B *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
              <input
                name="optionC"
                required
                placeholder="Đáp án C *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
              <input
                name="optionD"
                required
                placeholder="Đáp án D *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A433C]">
                Đáp án đúng *
              </label>
              <select
                name="correctOption"
                className="mt-1 w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm font-semibold sm:w-48"
              >
                <option value="A">Đáp án A</option>
                <option value="B">Đáp án B</option>
                <option value="C">Đáp án C</option>
                <option value="D">Đáp án D</option>
              </select>
            </div>
          </>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#4A433C]">
            {questionType === "ESSAY"
              ? "Hướng dẫn chấm / Gợi ý đáp án chi tiết (hiển thị sau khi học sinh nộp bài)"
              : "Lời giải chi tiết (hiển thị sau khi học sinh nộp bài)"}
          </label>
          <textarea
            name="explanationMarkdown"
            rows={questionType === "ESSAY" ? 3 : 2}
            placeholder={
              questionType === "ESSAY"
                ? "Ghi các ý chính theo barem chấm điểm để học sinh tự đối chiếu sau khi nộp..."
                : "Giải thích ngắn gọn vì sao chọn đáp án này..."
            }
            className="mt-1 w-full rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B3B2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23]"
        >
          <Plus className="h-4 w-4" />
          {questionType === "ESSAY"
            ? "Thêm câu Tự luận / Đọc hiểu"
            : "Thêm câu Trắc nghiệm"}
        </button>
      </AdminActionForm>
    </section>
  );
}
