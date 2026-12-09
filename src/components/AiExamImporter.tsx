"use client";

import { useRef, useState, useTransition } from "react";
import {
  appendAiQuestionsToQuiz,
  createQuizzesFromAiImport,
} from "@/app/quan-tri/actions";
import {
  ClassTargetSelector,
  type ClassGroupOption,
  type CourseTargetOption,
} from "@/components/ClassTargetSelector";
import {
  AlertCircle,
  BookOpenText,
  CheckCircle2,
  FileUp,
  Loader2,
  Sparkles,
} from "lucide-react";

interface AiQuestion {
  sectionTitle: string;
  sectionPassage: string;
  questionType: "MCQ" | "ESSAY";
  maxScore: number;
  contentMarkdown: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: "A" | "B" | "C" | "D" | "";
  explanationMarkdown: string;
}

interface AiExamDraft {
  selected: boolean;
  title: string;
  description: string;
  examType: "MCQ" | "ESSAY" | "MIXED";
  durationMinutes: number;
  maxAttempts: number;
  passageMarkdown: string;
  questions: AiQuestion[];
}

interface AiExamImporterProps {
  courses?: CourseTargetOption[];
  classGroups?: ClassGroupOption[];
  fixedCourseId?: string;
  fixedCourseTitle?: string;
  targetQuizId?: string;
  compact?: boolean;
}

export function AiExamImporter({
  courses = [],
  classGroups = [],
  fixedCourseId,
  fixedCourseTitle,
  targetQuizId,
  compact = false,
}: AiExamImporterProps) {
  const [courseId, setCourseId] = useState(fixedCourseId ?? "");
  const [targetGrade, setTargetGrade] = useState("");
  const [targetClassGroupId, setTargetClassGroupId] = useState("");
  const [mode, setMode] = useState<"local" | "ai">("local");
  const [rawText, setRawText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [drafts, setDrafts] = useState<AiExamDraft[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function analyzeInput(file?: File | null) {
    setAnalyzing(true);
    setStatusMsg(null);
    setDrafts([]);

    try {
      const fd = new FormData();
      fd.append("mode", mode);
      if (file) {
        fd.append("file", file);
      } else if (rawText.trim()) {
        fd.append("rawText", rawText.trim());
      } else {
        setStatusMsg({ type: "err", text: "Vui lòng chọn file hoặc dán nội dung đề." });
        setAnalyzing(false);
        return;
      }

      const res = await fetch("/api/admin/parse-exam-ai", {
        method: "POST",
        body: fd,
      });

      let data: {
        error?: string;
        exams?: Omit<AiExamDraft, "selected" | "maxAttempts">[];
        engine?: string;
        note?: string;
      } = {};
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
              : "Không thể phân tích tệp này.";
        setStatusMsg({ type: "err", text: data.error || fallbackMsg });
      } else if (!Array.isArray(data.exams) || data.exams.length === 0) {
        setStatusMsg({
          type: "err",
          text: "Phản hồi từ máy chủ không có dữ liệu đề hợp lệ. Vui lòng thử lại.",
        });
      } else {
        const list: AiExamDraft[] = data.exams.map(
          (ex: Omit<AiExamDraft, "selected" | "maxAttempts">) => ({
            ...ex,
            questions: ex.questions.map((q) => ({
              ...q,
              sectionTitle: q.sectionTitle ?? "",
              sectionPassage: q.sectionPassage ?? "",
            })),
            selected: true,
            maxAttempts: 3,
          })
        );
        setDrafts(list);
        setStatusMsg({
          type: "ok",
          text:
            data.note ||
            `Đã bóc tách thành công ${list.length} đề luyện tập (${
              data.engine === "gemini" ? "AI Gemini" : "Bộ đọc trực tiếp — 0ms"
            })! Hãy kiểm tra nhanh rồi bấm Lưu.`,
        });
      }
    } catch {
      setStatusMsg({ type: "err", text: "Lỗi kết nối mạng khi gửi file cho AI." });
    } finally {
      setAnalyzing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function updateDraft(index: number, patch: Partial<AiExamDraft>) {
    setDrafts((prev) =>
      prev.map((d, i) => (i === index ? { ...d, ...patch } : d))
    );
  }

  const effectiveCourseId = fixedCourseId ?? courseId;

  function handleSaveSelected() {
    const chosen = drafts.filter((d) => d.selected);
    if (chosen.length === 0) return;
    setStatusMsg(null);

    startTransition(async () => {
      if (targetQuizId) {
        const res = await appendAiQuestionsToQuiz(
          targetQuizId,
          chosen.map((c) => ({
            title: c.title,
            passageMarkdown: c.passageMarkdown,
            questions: c.questions,
          }))
        );
        if (res.error) {
          setStatusMsg({ type: "err", text: res.error });
        } else {
          setStatusMsg({
            type: "ok",
            text: `Đã thêm ${chosen.length} phần đề (${res.insertedCount} câu hỏi, mỗi phần giữ nguyên ngữ liệu riêng) vào đề hiện tại!`,
          });
          setDrafts([]);
          setRawText("");
        }
        return;
      }

      const res = await createQuizzesFromAiImport(
        chosen.map((c) => ({
          title: c.title,
          description: c.description,
          examType: c.examType,
          durationMinutes: c.durationMinutes,
          maxAttempts: c.maxAttempts,
          courseId: effectiveCourseId || null,
          targetGrade,
          classGroupId: targetClassGroupId || null,
          passageMarkdown: c.passageMarkdown,
          questions: c.questions,
        }))
      );

      if (res.error) {
        setStatusMsg({ type: "err", text: res.error });
      } else {
        setStatusMsg({
          type: "ok",
          text: `Đã tạo thành công ${res.createdCount} đề luyện tập (kèm ngữ liệu & toàn bộ câu hỏi) vào hệ thống!`,
        });
        setDrafts([]);
        setRawText("");
      }
    });
  }

  const selectedCount = drafts.filter((d) => d.selected).length;

  return (
    <section
      className={`rounded-2xl border-2 border-[#9B3B2E]/25 bg-gradient-to-br from-[#FFFDF9] to-[#FAF3E9] shadow-xs ${
        compact ? "p-4" : "p-5"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#2F5D50] px-2.5 py-0.5 text-[11px] font-bold text-white">
            <Sparkles className="h-3 w-3" /> Bóc tách đề tự động
          </span>
          <h2
            className={`font-literary mt-1.5 font-bold text-[#1F2421] ${
              compact ? "text-base" : "text-lg"
            }`}
          >
            {targetQuizId
              ? "Tự động bóc câu hỏi & ngữ liệu từ Word / PDF / Ảnh thêm vào đề này"
              : fixedCourseTitle
              ? `Tạo đề nhanh từ file cho: ${fixedCourseTitle}`
              : "Tạo nhanh Đề Đọc hiểu / Tự luận / Kết hợp từ Word, PDF hoặc Ảnh"}
          </h2>
          {!compact && (
            <p className="mt-1 text-xs text-[#544C44]">
              Tải lên file Word (`.docx`), PDF hoặc ảnh chụp — kể cả file chứa <strong>nhiều đề (Đề 7, Đề 8...)</strong> hay kết hợp <strong>Trắc nghiệm + Tự luận</strong>.
            </p>
          )}
        </div>

        <div className="grid w-full grid-cols-1 gap-1 rounded-xl border border-[#D8CEC0] bg-white p-1 text-xs font-semibold sm:inline-flex sm:w-auto">
          <button
            type="button"
            onClick={() => setMode("local")}
            className={`rounded-lg px-2.5 py-1.5 text-center transition-colors sm:py-1 ${
              mode === "local"
                ? "bg-[#2F5D50] text-white"
                : "text-[#544C44] hover:text-[#1F2421]"
            }`}
          >
            Trực tiếp (Nhanh, không cần AI)
          </button>
          <button
            type="button"
            onClick={() => setMode("ai")}
            className={`rounded-lg px-2.5 py-1.5 text-center transition-colors sm:py-1 ${
              mode === "ai"
                ? "bg-[#9B3B2E] text-white"
                : "text-[#544C44] hover:text-[#1F2421]"
            }`}
          >
            Dùng AI Gemini (Ảnh / Scan)
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:col-span-3">
          <input
            ref={fileRef}
            type="file"
            accept=".docx,.pdf,.txt,.md,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void analyzeInput(f);
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={analyzing}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#9B3B2E] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#7F2E23] disabled:opacity-60 sm:text-sm"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> AI đang đọc & tách đề...
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4" /> Chọn File Word / PDF / Ảnh
              </>
            )}
          </button>

          {!targetQuizId && !fixedCourseId && classGroups.length > 0 && (
            <div className="w-full min-w-0 pt-1">
              <ClassTargetSelector
                classGroups={classGroups}
                courses={courses}
                compact
                onChangeTarget={({
                  targetGrade: g,
                  classGroupId: cid,
                  courseId: crsId,
                }) => {
                  setTargetGrade(g);
                  setTargetClassGroupId(cid);
                  setCourseId(crsId);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Hoặc dán văn bản trực tiếp cho AI bóc tách */}
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-semibold text-[#6B635B] hover:text-[#1F2421]">
          Hoặc dán trực tiếp nội dung đề văn bản để AI bóc tách...
        </summary>
        <div className="mt-2 space-y-2">
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Dán toàn bộ đề Đọc hiểu / Tự luận / Trắc nghiệm vào đây..."
            className="w-full rounded-xl border border-[#D8CEC0] bg-white p-3 text-xs focus:border-[#9B3B2E] focus:outline-none"
          />
          <button
            type="button"
            disabled={analyzing || !rawText.trim()}
            onClick={() => void analyzeInput(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2 text-xs font-semibold text-white hover:bg-[#244A3F] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" /> Phân tích văn bản bằng AI
          </button>
        </div>
      </details>

      {statusMsg && (
        <div
          role="status"
          className={`mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
            statusMsg.type === "ok"
              ? "border border-[#2F5D50]/30 bg-[#EDF5F2] text-[#2F5D50]"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {statusMsg.type === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Danh sách các đề AI đã bóc tách để giáo viên duyệt trước khi lưu */}
      {drafts.length > 0 && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#1F2421]">
              Xem trước các đề AI tìm thấy ({selectedCount}/{drafts.length} đề được chọn):
            </p>
            <button
              type="button"
              disabled={isPending || selectedCount === 0}
              onClick={handleSaveSelected}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2F5D50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#244A3F] disabled:opacity-50"
            >
              {isPending
                ? "Đang lưu vào Neon..."
                : targetQuizId
                ? `Thêm toàn bộ câu hỏi của ${selectedCount} phần vào đề này`
                : `Tạo ${selectedCount} đề luyện tập đã chọn`}
            </button>
          </div>

          <div className="space-y-3">
            {drafts.map((draft, idx) => {
              const mcqNum = draft.questions.filter((q) => q.questionType === "MCQ").length;
              const essayNum = draft.questions.filter((q) => q.questionType === "ESSAY").length;
              const hasAnyPassage =
                Boolean(draft.passageMarkdown) ||
                draft.questions.some((q) => Boolean(q.sectionPassage?.trim()));
              const sectionCount = new Set(
                draft.questions.map((q) => (q.sectionTitle ?? "").trim()).filter(Boolean)
              ).size;

              return (
                <div
                  key={idx}
                  className={`rounded-2xl border bg-white p-4 shadow-xs transition-opacity ${
                    draft.selected ? "border-[#2F5D50]/40" : "border-[#E8E1D5] opacity-60"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="checkbox"
                      checked={draft.selected}
                      onChange={(e) =>
                        updateDraft(idx, { selected: e.target.checked })
                      }
                      className="h-4 w-4"
                    />
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => updateDraft(idx, { title: e.target.value })}
                      className="min-w-[160px] flex-1 rounded-lg border border-[#D8CEC0] px-2.5 py-1.5 text-sm font-bold text-[#1F2421]"
                    />
                    <div className="flex items-center gap-1.5 text-xs">
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={draft.durationMinutes}
                        onChange={(e) =>
                          updateDraft(idx, {
                            durationMinutes: Number(e.target.value) || 45,
                          })
                        }
                        className="w-16 rounded-lg border border-[#D8CEC0] px-2 py-1 text-center font-semibold"
                      />
                      <span className="text-[#6B635B]">phút</span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                    {sectionCount > 0 && (
                      <span className="rounded-full bg-[#9B3B2E]/10 px-2.5 py-0.5 text-[#9B3B2E]">
                        {sectionCount} phần riêng biệt
                      </span>
                    )}
                    {essayNum > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                        {essayNum} câu Tự luận / Đọc hiểu
                      </span>
                    )}
                    {mcqNum > 0 && (
                      <span className="rounded-full bg-[#EDF5F2] px-2.5 py-0.5 text-[#2F5D50]">
                        {mcqNum} câu Trắc nghiệm
                      </span>
                    )}
                    {hasAnyPassage && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F3ECE1] px-2.5 py-0.5 text-[#9B3B2E]">
                        <BookOpenText className="h-3 w-3" /> Có ngữ liệu đọc hiểu
                      </span>
                    )}
                  </div>

                  {draft.passageMarkdown && (
                    <p className="mt-2 line-clamp-3 whitespace-pre-line rounded-xl bg-[#FAF7F2] p-2.5 text-xs text-[#4A433C] border border-[#EFE8DD]">
                      {draft.passageMarkdown}
                    </p>
                  )}

                  <ul className="mt-2.5 space-y-1.5 text-xs text-[#3A332C]">
                    {draft.questions.map((q, qIdx) => {
                      const prevSec =
                        qIdx > 0 ? draft.questions[qIdx - 1].sectionTitle.trim() : "";
                      const prevPassage =
                        qIdx > 0 ? draft.questions[qIdx - 1].sectionPassage.trim() : "";
                      const curSec = q.sectionTitle.trim();
                      const curPassage = q.sectionPassage.trim();
                      const showSectionHeader =
                        (Boolean(curSec) && curSec !== prevSec) ||
                        (Boolean(curPassage) && curPassage !== prevPassage);
                      return (
                        <li key={qIdx} className="space-y-1">
                          {showSectionHeader && (
                            <div className="mt-2 rounded-lg bg-[#FAF3E9] px-2.5 py-1 text-[11px] font-bold text-[#9B3B2E]">
                              {curSec || "Ngữ liệu đọc hiểu"}
                              {curPassage && (
                                <p className="mt-0.5 line-clamp-2 font-normal text-[#544C44]">
                                  Ngữ liệu: {curPassage}
                                </p>
                              )}
                            </div>
                          )}
                          <div className="flex items-start gap-2">
                            <span className="shrink-0 font-bold text-[#9B3B2E]">
                              Câu {qIdx + 1}:
                            </span>
                            <span className="line-clamp-2 min-w-0 flex-1 break-words">
                              {q.contentMarkdown}{" "}
                              <span className="text-[#6B635B]">({q.maxScore}đ)</span>
                              {q.questionType === "MCQ" && q.correctOption && (
                                <span className="ml-1 rounded bg-[#EDF5F2] px-1.5 py-0.5 font-bold text-[#2F5D50]">
                                  ĐA: {q.correctOption}
                                </span>
                              )}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
