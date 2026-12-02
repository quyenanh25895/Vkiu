"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { groupQuestionsBySection } from "@/lib/utils";
import {
  AlertCircle,
  BookOpenText,
  Camera,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";

export interface PublicQuestion {
  id: string;
  order: number;
  sectionTitle?: string;
  sectionPassage?: string;
  questionType: string; // "MCQ" | "ESSAY"
  maxScore: number;
  contentMarkdown: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
}

export interface EssayAnswer {
  text?: string;
  fileUrl?: string;
  imageDataUrl?: string;
  pdfDataUrl?: string;
  fileName?: string;
}

export type AnswerValue = "A" | "B" | "C" | "D" | EssayAnswer;

interface ReviewItem {
  questionId: string;
  questionType: string;
  maxScore: number;
  selectedOption: string | null;
  essayAnswer: EssayAnswer | null;
  correctOption: string;
  isCorrect: boolean | null;
  explanationMarkdown: string;
}

interface GradedResult {
  gradingStatus: string;
  submissionPdfUrl?: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  mcqCount: number;
  essayCount: number;
  durationSeconds: number;
  lateLocked?: boolean;
  review: ReviewItem[];
}

interface ActiveAttemptInit {
  attemptId: string;
  remainingSeconds: number;
  answers: Record<string, AnswerValue>;
}

interface QuizRunnerProps {
  quizId: string;
  userId: string;
  durationMinutes: number;
  passageMarkdown?: string;
  questions: PublicQuestion[];
  canAttempt: boolean;
  blockReason?: string | null;
  activeAttempt?: ActiveAttemptInit | null;
}

function countWords(text?: string): number {
  if (!text) return 0;
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function isQuestionAnswered(val?: AnswerValue): boolean {
  if (!val) return false;
  if (typeof val === "string") return true;
  return Boolean(
    (val.text && val.text.trim().length > 0) ||
      (val.fileUrl && val.fileUrl.trim().length > 0) ||
      val.imageDataUrl ||
      val.pdfDataUrl
  );
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Tệp không phải là ảnh hợp lệ."));
      img.onload = () => {
        const maxWidth = 1280;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Trình duyệt không hỗ trợ nén ảnh."));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function QuizRunner({
  quizId,
  userId,
  durationMinutes,
  passageMarkdown = "",
  questions,
  canAttempt,
  blockReason,
  activeAttempt,
}: QuizRunnerProps) {
  const storageKey = `quiz_draft_${quizId}_${userId}`;
  const totalSeconds = durationMinutes * 60;

  const [attemptId, setAttemptId] = useState<string | null>(
    activeAttempt?.attemptId ?? null
  );
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(
    activeAttempt?.answers ?? {}
  );
  const [remainingSeconds, setRemainingSeconds] = useState(
    activeAttempt?.remainingSeconds ?? totalSeconds
  );
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GradedResult | null>(null);
  const [showPassage, setShowPassage] = useState(true);
  const [uploadingQId, setUploadingQId] = useState<string | null>(null);

  const autoSubmittedRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const started = attemptId !== null;
  const essayCount = questions.filter((q) => q.questionType === "ESSAY").length;
  const mcqCount = questions.filter((q) => q.questionType === "MCQ").length;

  const scheduleServerAutosave = useCallback(
    (currentAttemptId: string, nextAnswers: Record<string, AnswerValue>) => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      setSaveState("saving");
      autosaveTimerRef.current = setTimeout(async () => {
        try {
          // Khi lưu nháp chỉ gửi text + fileUrl + ảnh (không gửi PDF base64 lớn trong mỗi lần autosave)
          const lightAnswers: Record<string, AnswerValue> = {};
          for (const [k, v] of Object.entries(nextAnswers)) {
            if (typeof v === "string") {
              lightAnswers[k] = v;
            } else {
              lightAnswers[k] = {
                text: v.text,
                fileUrl: v.fileUrl,
                imageDataUrl: v.imageDataUrl,
                fileName: v.fileName,
              };
            }
          }
          const res = await fetch(`/api/quizzes/${quizId}/autosave`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ attemptId: currentAttemptId, answers: lightAnswers }),
          });
          if (res.ok) {
            setSaveState("saved");
          }
        } catch {
          setSaveState("idle");
        }
      }, 2500);
    },
    [quizId]
  );

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const submitQuiz = useCallback(async () => {
    if (!attemptId || submitting || result) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/quizzes/${quizId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, answers }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể nộp bài.");
      } else {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        setResult(data);
        setAttemptId(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setError(
        "Mất kết nối mạng! Bài làm đã được lưu tạm, hãy bấm Nộp bài lại khi có mạng."
      );
    } finally {
      setSubmitting(false);
    }
  }, [answers, attemptId, quizId, result, storageKey, submitting]);

  useEffect(() => {
    if (!started || result) return;
    if (remainingSeconds <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitQuiz();
      }
      return;
    }

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [started, remainingSeconds, result, submitQuiz]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    autoSubmittedRef.current = false;

    try {
      const res = await fetch(`/api/quizzes/${quizId}/start`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể bắt đầu bài tập.");
      } else {
        setResult(null);
        setAttemptId(data.attemptId);
        setAnswers(data.answers ?? {});
        setRemainingSeconds(data.remainingSeconds ?? totalSeconds);
        setSaveState("idle");
      }
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setStarting(false);
    }
  }

  function updateAnswer(questionId: string, value: AnswerValue) {
    if (!attemptId) return;
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      try {
        localStorage.setItem(storageKey, JSON.stringify({ attemptId, answers: next }));
      } catch {
        // ignore quota
      }
      scheduleServerAutosave(attemptId, next);
      return next;
    });
  }

  function updateEssayField(questionId: string, patch: Partial<EssayAnswer>) {
    const current = answers[questionId];
    const base: EssayAnswer =
      typeof current === "object" && current !== null ? current : {};
    updateAnswer(questionId, { ...base, ...patch });
  }

  async function handleEssayFileChange(
    questionId: string,
    _questionLabel: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingQId(questionId);

    try {
      // Giữ ảnh/PDF tạm trong bài làm; khi bấm "Nộp bài", server sẽ tổng hợp TẤT CẢ thành 1 file PDF duy nhất đẩy lên Drive!
      if (file.type.startsWith("image/")) {
        const dataUrl = await compressImageToDataUrl(file);
        updateEssayField(questionId, {
          imageDataUrl: dataUrl,
          pdfDataUrl: undefined,
          fileName: file.name,
        });
        return;
      }

      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        if (file.size > 4 * 1024 * 1024) {
          setError("File PDF đính kèm mỗi câu tối đa 4 MB.");
          return;
        }
        const pdfDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("Không đọc được file PDF."));
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(file);
        });
        updateEssayField(questionId, {
          pdfDataUrl,
          imageDataUrl: undefined,
          fileName: file.name,
        });
        return;
      }

      setError(
        "Để tự động gộp vào 1 file PDF duy nhất, vui lòng chọn Ảnh chụp (.jpg/.png) hoặc file .PDF (hoặc dán link Google Drive/Docs vào ô bên cạnh)."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xử lý tệp bài làm.");
    } finally {
      setUploadingQId(null);
      e.target.value = "";
    }
  }

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const answeredCount = questions.filter((q) => isQuestionAnswered(answers[q.id])).length;

  // Màn hình kết quả sau khi nộp bài
  if (result) {
    const reviewMap = new Map(result.review.map((r) => [r.questionId, r]));
    const isPendingEssay = result.gradingStatus === "PENDING_REVIEW";

    return (
      <div className="space-y-6">
        <div className="rounded-3xl border border-[#2F5D50]/30 bg-[#EDF5F2] p-6 text-center sm:p-8">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#2F5D50]" />
          <h2 className="font-literary mt-3 text-2xl font-bold text-[#1F2421]">
            {isPendingEssay ? "Đã nộp bài thành công!" : "Đã chấm điểm xong!"}
          </h2>

          {isPendingEssay ? (
            <div className="mt-2 space-y-1">
              <p className="inline-block rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold text-amber-900">
                Đang chờ cô giáo chấm phần Tự luận ({result.essayCount} câu)
              </p>
              {result.mcqCount > 0 && (
                <p className="text-sm text-[#4A433C]">
                  Phần Trắc nghiệm đúng{" "}
                  <strong>
                    {result.correctCount}/{result.mcqCount}
                  </strong>{" "}
                  câu. Điểm tổng sẽ hiển thị sau khi cô chấm xong phần tự luận.
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="font-literary mt-2 text-4xl font-bold text-[#9B3B2E]">
                {result.score.toFixed(1)} / 10 điểm
              </p>
              <p className="mt-1 text-sm text-[#4A433C]">
                Đúng <strong>{result.correctCount}/{result.totalQuestions}</strong> câu hỏi
              </p>
            </>
          )}

          {result.submissionPdfUrl && (
            <div className="mt-4">
              <a
                href={result.submissionPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#2F5D50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#244A3F]"
              >
                <ExternalLink className="h-4 w-4" />
                Xem file PDF bài làm tổng hợp (Google Drive)
              </a>
            </div>
          )}

          {result.lateLocked && (
            <p className="mt-2 text-xs text-amber-800">
              Bài nộp quá thời gian quy định nên hệ thống đã chốt trên bản lưu nháp trước khi hết giờ.
            </p>
          )}
          {canAttempt && (
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={starting}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#9B3B2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23] disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" /> Làm lại bài tập này
            </button>
          )}
        </div>

        <div className="space-y-4">
          <h3 className="font-literary text-xl font-bold text-[#1F2421]">
            Bài làm của bạn & Gợi ý đáp án / Hướng dẫn chấm
          </h3>
          {questions.map((q, idx) => {
            const rev = reviewMap.get(q.id);
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#F3ECE1] px-2.5 py-1 text-xs font-bold text-[#9B3B2E]">
                      Câu {idx + 1}
                    </span>
                    <span className="text-xs font-medium text-[#6B635B]">
                      ({q.maxScore} điểm)
                    </span>
                  </div>
                  {q.questionType === "MCQ" ? (
                    rev?.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2F5D50]">
                        <CheckCircle2 className="h-4 w-4" /> Chính xác
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
                        <XCircle className="h-4 w-4" /> Chưa đúng (Đáp án: {rev?.correctOption})
                      </span>
                    )
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      Tự luận — Chờ cô chấm
                    </span>
                  )}
                </div>

                <div className="mt-2.5 text-sm sm:text-base">
                  <MarkdownRenderer content={q.contentMarkdown} />
                </div>

                {q.questionType === "MCQ" ? (
                  <div className="mt-3 space-y-2">
                    {[
                      { key: "A", text: q.optionA },
                      { key: "B", text: q.optionB },
                      { key: "C", text: q.optionC },
                      { key: "D", text: q.optionD },
                    ].map((opt) => {
                      const isCorrectOpt = rev?.correctOption === opt.key;
                      const isPickedWrong =
                        rev?.selectedOption === opt.key && !rev?.isCorrect;
                      let cls = "border-[#EFE8DD] bg-[#FAF7F2] text-[#3A332C]";
                      if (isCorrectOpt) {
                        cls = "border-[#2F5D50] bg-[#EDF5F2] font-semibold text-[#1F2421]";
                      } else if (isPickedWrong) {
                        cls = "border-red-300 bg-red-50 text-red-800";
                      }
                      return (
                        <div key={opt.key} className={`rounded-xl border px-3.5 py-2.5 text-sm ${cls}`}>
                          <span className="font-bold">{opt.key}.</span> {opt.text}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-3 space-y-2 rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-3.5 text-sm">
                    <p className="text-xs font-bold uppercase text-[#6B635B]">
                      Bài làm đã nộp của bạn:
                    </p>
                    {rev?.essayAnswer?.text ? (
                      <p className="whitespace-pre-wrap leading-relaxed text-[#1F2421]">
                        {rev.essayAnswer.text}
                      </p>
                    ) : (
                      <p className="text-xs italic text-[#8C837A]">(Không nhập văn bản)</p>
                    )}
                    {rev?.essayAnswer?.fileUrl && (
                      <a
                        href={rev.essayAnswer.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D50] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mở link file đáp án đã đính kèm
                      </a>
                    )}
                    {rev?.essayAnswer?.imageDataUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rev.essayAnswer.imageDataUrl}
                        alt="Ảnh bài làm"
                        className="mt-2 max-h-72 rounded-xl border border-[#D8CEC0] object-contain"
                      />
                    )}
                  </div>
                )}

                {rev?.explanationMarkdown && (
                  <div className="mt-3 rounded-xl border border-[#2F5D50]/25 bg-[#EDF5F2]/60 p-3.5 text-sm">
                    <p className="text-xs font-bold uppercase text-[#2F5D50]">
                      {q.questionType === "ESSAY"
                        ? "Hướng dẫn chấm / Gợi ý đáp án"
                        : "Lời giải chi tiết"}
                    </p>
                    <MarkdownRenderer content={rev.explanationMarkdown} className="mt-1 text-sm" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Màn hình chờ trước khi bắt đầu
  if (!started) {
    return (
      <div className="rounded-3xl border border-[#E8E1D5] bg-white p-6 text-center shadow-xs sm:p-10">
        <Clock className="mx-auto h-11 w-11 text-[#9B3B2E]" />
        <h2 className="font-literary mt-3 text-xl font-bold text-[#1F2421]">
          Sẵn sàng làm bài?
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#544C44]">
          Đề gồm <strong>{questions.length} câu hỏi</strong>
          {essayCount > 0 && mcqCount > 0
            ? ` (${essayCount} câu Tự luận/Đọc hiểu & ${mcqCount} câu Trắc nghiệm)`
            : essayCount > 0
            ? ` (Đọc hiểu & Tự luận — hỗ trợ viết bài trực tiếp hoặc gửi ảnh/link bài làm)`
            : ` (Trắc nghiệm)`}
          , thời gian <strong>{durationMinutes} phút</strong>. Hệ thống tự lưu nháp liên tục.
        </p>

        {error && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" /> {error}
          </p>
        )}

        {!canAttempt || questions.length === 0 ? (
          <p className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800 border border-amber-200">
            <AlertCircle className="h-4 w-4" />
            {questions.length === 0
              ? "Đề này hiện chưa có câu hỏi nào."
              : blockReason || "Bạn không thể làm thêm lượt mới cho đề này."}
          </p>
        ) : (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={starting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#9B3B2E] px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:bg-[#7F2E23] disabled:opacity-60 transition-colors"
            >
              {starting ? "Đang khởi tạo phiên làm bài..." : "Bắt đầu tính giờ làm bài"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // Màn hình đang làm bài
  return (
    <div className="space-y-5">
      {/* Thanh đếm ngược cố định */}
      <div className="sticky top-[65px] z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E4DBCE] bg-white/95 px-4 py-3 shadow-sm backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <Clock
            className={`h-5 w-5 ${
              remainingSeconds <= 60 ? "animate-pulse text-red-600" : "text-[#9B3B2E]"
            }`}
          />
          <span
            className={`font-mono text-lg font-bold ${
              remainingSeconds <= 60 ? "text-red-600" : "text-[#1F2421]"
            }`}
          >
            {mins.toString().padStart(2, "0")}:{secs.toString().padStart(2, "0")}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-[#544C44]">
          <span>
            Đã làm: <strong className="text-[#2F5D50]">{answeredCount}</strong>/{questions.length}
          </span>
          {saveState === "saving" && (
            <span className="hidden text-[#8C837A] sm:inline">Đang lưu nháp...</span>
          )}
          {saveState === "saved" && (
            <span className="hidden items-center gap-1 text-[#2F5D50] sm:inline-flex">
              <Cloud className="h-3.5 w-3.5" /> Đã lưu
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void submitQuiz()}
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2 text-xs font-semibold text-white hover:bg-[#244A3F] disabled:opacity-60 sm:text-sm"
        >
          <Send className="h-4 w-4" />
          {submitting ? "Đang nộp..." : "Nộp bài"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Khung Ngữ liệu Đọc hiểu chung */}
      {passageMarkdown.trim() && (
        <section className="rounded-2xl border-2 border-[#D8CEC0] bg-[#FFFDF9] p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-[#EFE8DD] pb-2.5">
            <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#9B3B2E]">
              <BookOpenText className="h-5 w-5" />
              Ngữ liệu Đọc hiểu
            </h2>
            <button
              type="button"
              onClick={() => setShowPassage((p) => !p)}
              className="text-xs font-semibold text-[#6B635B] hover:text-[#1F2421]"
            >
              {showPassage ? "Thu gọn" : "Mở rộng"}
            </button>
          </div>
          {showPassage && (
            <div className="mt-3 text-sm sm:text-base">
              <MarkdownRenderer content={passageMarkdown} />
            </div>
          )}
        </section>
      )}

      {/* Danh sách câu hỏi — gói chung theo từng phần/đề cùng ngữ liệu riêng */}
      <div className="space-y-6">
        {groupQuestionsBySection(questions).map((group, gIdx) => (
          <div
            key={gIdx}
            className={`space-y-4 ${
              group.sectionTitle || group.sectionPassage
                ? "rounded-3xl border-2 border-[#D8CEC0] bg-[#FFFDF9] p-4 sm:p-5"
                : ""
            }`}
          >
            {(group.sectionTitle || group.sectionPassage) && (
              <div className="rounded-2xl border border-[#EFE8DD] bg-[#FAF3E9] p-4">
                {group.sectionTitle && (
                  <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#9B3B2E]">
                    <BookOpenText className="h-5 w-5 shrink-0" />
                    {group.sectionTitle}
                  </h2>
                )}
                {group.sectionPassage && (
                  <div className="mt-2.5 text-sm sm:text-base">
                    <MarkdownRenderer content={group.sectionPassage} />
                  </div>
                )}
              </div>
            )}

            {group.items.map(({ question: q, globalIndex }, localIdx) => {
              const val = answers[q.id];
              const essayVal: EssayAnswer =
                typeof val === "object" && val !== null ? val : {};

              return (
                <section
                  key={q.id}
                  id={`cau-${globalIndex + 1}`}
                  className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#F3ECE1] px-2.5 py-1 text-xs font-bold text-[#9B3B2E]">
                      Câu {group.sectionTitle ? localIdx + 1 : globalIndex + 1}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        q.questionType === "ESSAY"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-[#EDF5F2] text-[#2F5D50]"
                      }`}
                    >
                      {q.questionType === "ESSAY" ? "Tự luận / Đọc hiểu" : "Trắc nghiệm"}
                    </span>
                    <span className="text-xs font-medium text-[#6B635B]">
                      ({q.maxScore} điểm)
                    </span>
                  </div>

                  <div className="mt-2.5 text-base">
                    <MarkdownRenderer content={q.contentMarkdown} />
                  </div>

                  {q.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={q.imageUrl}
                      alt={`Hình minh họa câu ${globalIndex + 1}`}
                      className="mt-3 max-h-60 rounded-xl border border-[#E8E1D5] object-contain"
                    />
                  )}

                  {q.questionType === "MCQ" ? (
                    <div className="mt-4 space-y-2.5">
                      {(
                        [
                          { key: "A", text: q.optionA },
                          { key: "B", text: q.optionB },
                          { key: "C", text: q.optionC },
                          { key: "D", text: q.optionD },
                        ] as const
                      ).map((opt) => {
                        const isSelected = val === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => updateAnswer(q.id, opt.key)}
                            className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-sm transition-all sm:text-base ${
                              isSelected
                                ? "border-[#9B3B2E] bg-[#9B3B2E]/10 font-semibold text-[#1F2421]"
                                : "border-[#EFE8DD] bg-[#FAF7F2] text-[#2C2824] hover:border-[#D4C8B8]"
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                isSelected
                                  ? "bg-[#9B3B2E] text-white"
                                  : "bg-white text-[#544C44] border border-[#D8CEC0]"
                              }`}
                            >
                              {opt.key}
                            </span>
                            <span className="pt-0.5 leading-snug">{opt.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#6B635B]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#3A332C]">
                            <FileText className="h-3.5 w-3.5 text-[#9B3B2E]" />
                            Viết câu trả lời / bài làm trực tiếp
                          </span>
                          <span className="font-mono text-[11px]">
                            {countWords(essayVal.text)} từ
                          </span>
                        </div>
                        <textarea
                          rows={q.maxScore >= 2 ? 7 : 4}
                          value={essayVal.text ?? ""}
                          onChange={(e) => updateEssayField(q.id, { text: e.target.value })}
                          placeholder="Nhập câu trả lời của bạn tại đây..."
                          className="mt-1.5 w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] p-3.5 text-sm leading-relaxed text-[#1F2421] focus:border-[#9B3B2E] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="rounded-xl border border-dashed border-[#D4C8B8] bg-[#FAF7F2] p-3.5 space-y-2.5">
                        <p className="text-xs font-semibold text-[#4A433C]">
                          Hoặc nộp bài viết tay / file đáp án (Ảnh, PDF, Word):
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#2F5D50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#244A3F]">
                            {uploadingQId === q.id ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Đang tải lên Drive...
                              </>
                            ) : (
                              <>
                                <Camera className="h-4 w-4" />
                                Chụp ảnh / Tải file (PDF, Word)
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              disabled={uploadingQId === q.id}
                              onChange={(e) =>
                                void handleEssayFileChange(
                                  q.id,
                                  String(group.sectionTitle ? localIdx + 1 : globalIndex + 1),
                                  e
                                )
                              }
                              className="hidden"
                            />
                          </label>

                          <div className="relative flex-1">
                            <Link2 className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8C837A]" />
                            <input
                              type="url"
                              value={essayVal.fileUrl ?? ""}
                              onChange={(e) =>
                                updateEssayField(q.id, { fileUrl: e.target.value })
                              }
                              placeholder="Hoặc dán link Google Drive / Docs bài làm..."
                              className="w-full rounded-xl border border-[#D8CEC0] bg-white py-2 pl-8 pr-3 text-xs focus:border-[#2F5D50] focus:outline-none"
                            />
                          </div>
                        </div>

                        {essayVal.pdfDataUrl && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2F5D50]/25 bg-[#EDF5F2] px-3 py-2 text-xs text-[#2F5D50]">
                            <span className="font-semibold">
                              📄 Đã đính kèm PDF: {essayVal.fileName || "bai-lam.pdf"} (sẽ gộp chung vào 1 file PDF khi nộp bài)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateEssayField(q.id, {
                                  pdfDataUrl: undefined,
                                  fileName: undefined,
                                })
                              }
                              className="text-red-600 hover:underline"
                            >
                              Gỡ bỏ
                            </button>
                          </div>
                        )}

                        {essayVal.fileUrl && !essayVal.imageDataUrl && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2F5D50]/25 bg-[#EDF5F2] px-3 py-2 text-xs text-[#2F5D50]">
                            <a
                              href={essayVal.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 font-semibold hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Đã đính kèm: {essayVal.fileName || "File bài làm trên Google Drive"}
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                updateEssayField(q.id, {
                                  fileUrl: "",
                                  fileName: undefined,
                                })
                              }
                              className="text-red-600 hover:underline"
                            >
                              Gỡ bỏ
                            </button>
                          </div>
                        )}

                        {essayVal.imageDataUrl && (
                          <div className="relative inline-block">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={essayVal.imageDataUrl}
                              alt="Ảnh bài làm đã đính kèm"
                              className="max-h-56 rounded-xl border border-[#D8CEC0] object-contain"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateEssayField(q.id, {
                                  imageDataUrl: undefined,
                                  fileName: undefined,
                                })
                              }
                              title="Xóa ảnh đính kèm"
                              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-red-600/90 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                            >
                              <Trash2 className="h-3 w-3" /> Xóa ảnh
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex justify-center pb-6">
        <button
          type="button"
          onClick={() => void submitQuiz()}
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#9B3B2E] px-6 py-4 text-base font-bold text-white shadow-sm hover:bg-[#7F2E23] disabled:opacity-60 sm:w-auto sm:min-w-64"
        >
          <Send className="h-5 w-5" />
          {submitting
            ? "Đang nộp bài..."
            : `Hoàn thành & Nộp bài (${answeredCount}/${questions.length})`}
        </button>
      </div>
    </div>
  );
}
