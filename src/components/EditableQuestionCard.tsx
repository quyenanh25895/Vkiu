"use client";

import { useState, useTransition } from "react";
import { deleteQuestion, updateQuestion } from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { useAdminToast } from "@/components/AdminToastProvider";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { RichMarkdownTextarea } from "@/components/RichMarkdownTextarea";
import { Check, Pencil, Save, Trash2, X } from "lucide-react";

interface EditableQuestionCardProps {
  quizId: string;
  displayNumber: number;
  question: {
    id: string;
    questionType: string;
    maxScore: number;
    contentMarkdown: string;
    imageUrl: string | null;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: string;
    explanationMarkdown: string;
  };
}

export function EditableQuestionCard({
  quizId,
  displayNumber,
  question,
}: EditableQuestionCardProps) {
  const [editing, setEditing] = useState(false);
  const [questionType, setQuestionType] = useState<"MCQ" | "ESSAY">(
    question.questionType === "MCQ" ? "MCQ" : "ESSAY"
  );
  const [maxScore, setMaxScore] = useState(question.maxScore);
  const [content, setContent] = useState(question.contentMarkdown);
  const [imageUrl, setImageUrl] = useState(question.imageUrl ?? "");
  const [optionA, setOptionA] = useState(question.optionA);
  const [optionB, setOptionB] = useState(question.optionB);
  const [optionC, setOptionC] = useState(question.optionC);
  const [optionD, setOptionD] = useState(question.optionD);
  const [correctOption, setCorrectOption] = useState<"A" | "B" | "C" | "D" | "">(
    (["A", "B", "C", "D"].includes(question.correctOption)
      ? question.correctOption
      : "A") as "A" | "B" | "C" | "D"
  );
  const [explanation, setExplanation] = useState(question.explanationMarkdown);
  const { notify } = useAdminToast();
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await updateQuestion({
          id: question.id,
          quizId,
          questionType,
          maxScore,
          contentMarkdown: content,
          imageUrl,
          optionA,
          optionB,
          optionC,
          optionD,
          correctOption: questionType === "MCQ" ? correctOption : "",
          explanationMarkdown: explanation,
        });

        if (res.error) {
          setError(res.error);
          notify({ type: "error", message: res.error });
        } else {
          setEditing(false);
          setSavedNotice(true);
          notify({
            type: "success",
            message: `Đã lưu chỉnh sửa Câu ${displayNumber}!`,
          });
          setTimeout(() => setSavedNotice(false), 2000);
        }
      } catch {
        const errMsg = "Không thể lưu câu hỏi. Vui lòng thử lại.";
        setError(errMsg);
        notify({ type: "error", message: errMsg });
      }
    });
  }

  if (editing) {
    return (
      <div className="rounded-2xl border-2 border-[#9B3B2E]/40 bg-[#FFFDF9] p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#9B3B2E] px-2.5 py-0.5 text-xs font-bold text-white">
              Đang sửa Câu {displayNumber}
            </span>
            <select
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value as "MCQ" | "ESSAY")}
              className="rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1 text-xs font-semibold"
            >
              <option value="ESSAY">Tự luận / Đọc hiểu</option>
              <option value="MCQ">Trắc nghiệm (A-D)</option>
            </select>
            <div className="flex items-center gap-1 text-xs">
              <input
                type="number"
                step="0.25"
                min="0.25"
                max="10"
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value) || 1)}
                className="w-16 rounded-lg border border-[#D8CEC0] bg-white px-2 py-1 text-center font-bold"
              />
              <span className="text-[#6B635B]">điểm</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#6B635B] hover:bg-[#F3ECE1]"
          >
            <X className="h-3.5 w-3.5" /> Đóng
          </button>
        </div>

        <RichMarkdownTextarea
          label="Nội dung câu hỏi"
          value={content}
          onChange={setContent}
          rows={4}
        />

        <input
          type="url"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="Link ảnh minh họa (tùy chọn)"
          className="w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-xs"
        />

        {questionType === "MCQ" && (
          <div className="space-y-2.5">
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={optionA}
                onChange={(e) => setOptionA(e.target.value)}
                placeholder="Đáp án A"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
              />
              <input
                value={optionB}
                onChange={(e) => setOptionB(e.target.value)}
                placeholder="Đáp án B"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
              />
              <input
                value={optionC}
                onChange={(e) => setOptionC(e.target.value)}
                placeholder="Đáp án C"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
              />
              <input
                value={optionD}
                onChange={(e) => setOptionD(e.target.value)}
                placeholder="Đáp án D"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[#4A433C]">Đáp án đúng:</span>
              <select
                value={correctOption}
                onChange={(e) =>
                  setCorrectOption(e.target.value as "A" | "B" | "C" | "D")
                }
                className="rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1 font-bold"
              >
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </div>
          </div>
        )}

        <RichMarkdownTextarea
          label={
            questionType === "ESSAY"
              ? "Hướng dẫn chấm / Gợi ý đáp án"
              : "Lời giải chi tiết"
          }
          value={explanation}
          onChange={setExplanation}
          rows={3}
        />

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#544C44]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2 text-xs font-semibold text-white hover:bg-[#244A3F] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {isPending ? "Đang lưu..." : "Lưu câu hỏi"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="rounded-md bg-[#F3ECE1] px-2 py-0.5 text-xs font-bold text-[#9B3B2E]">
            Câu {displayNumber}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              question.questionType === "ESSAY"
                ? "bg-amber-100 text-amber-900"
                : "bg-[#EDF5F2] text-[#2F5D50]"
            }`}
          >
            {question.questionType === "ESSAY" ? "Tự luận / Đọc hiểu" : "Trắc nghiệm"}
          </span>
          <span className="text-xs font-semibold text-[#6B635B]">
            ({question.maxScore} điểm)
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E4DBCE] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:border-[#9B3B2E] hover:text-[#9B3B2E]"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#2F5D50]" /> Đã lưu
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" /> Sửa
              </>
            )}
          </button>
          <AdminActionForm
            action={deleteQuestion}
            successMessage={`Đã xóa Câu ${displayNumber} khỏi đề.`}
            pendingMessage="Đang xóa câu hỏi..."
            confirmMessage={`Xác nhận xóa Câu ${displayNumber} khỏi đề này?`}
          >
            <input type="hidden" name="id" value={question.id} />
            <input type="hidden" name="quizId" value={quizId} />
            <button
              type="submit"
              title="Xóa câu hỏi"
              className="cursor-pointer rounded-lg p-1.5 text-[#8C837A] hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </AdminActionForm>
        </div>
      </div>

      <div className="mt-2.5 min-w-0 text-sm break-words">
        <MarkdownRenderer content={question.contentMarkdown} />
      </div>
      {question.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={question.imageUrl}
          alt={`Minh họa câu ${displayNumber}`}
          className="mt-2 max-h-48 max-w-full rounded-xl border border-[#E8E1D5] object-contain"
        />
      )}

      {question.questionType === "MCQ" && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 text-sm">
          {[
            { key: "A", val: question.optionA },
            { key: "B", val: question.optionB },
            { key: "C", val: question.optionC },
            { key: "D", val: question.optionD },
          ].map((opt) => (
            <div
              key={opt.key}
              className={`min-w-0 break-words rounded-xl border px-3 py-2 ${
                question.correctOption === opt.key
                  ? "border-[#2F5D50] bg-[#EDF5F2] font-semibold text-[#1F2421]"
                  : "border-[#EFE8DD] bg-[#FAF7F2] text-[#4A433C]"
              }`}
            >
              <span className="font-bold">{opt.key}.</span> {opt.val}
            </div>
          ))}
        </div>
      )}

      {question.explanationMarkdown && (
        <div className="mt-3 rounded-xl bg-[#FAF7F2] p-3 text-xs text-[#4A433C] border border-[#EFE8DD]">
          <strong className="text-[#9B3B2E]">
            {question.questionType === "ESSAY"
              ? "Hướng dẫn chấm / Gợi ý đáp án:"
              : "Lời giải:"}
          </strong>{" "}
          <MarkdownRenderer content={question.explanationMarkdown} className="mt-1 text-xs" />
        </div>
      )}
    </div>
  );
}
