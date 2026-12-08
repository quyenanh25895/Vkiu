"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { gradeEssayAttempt } from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { extractDriveFileId, getDrivePreviewUrl } from "@/lib/gdrive";
import { formatScore, groupQuestionsBySection } from "@/lib/utils";
import type { AiAttemptGradingDraft } from "@/lib/ai-grading";
import {
  AlertCircle,
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  XCircle,
} from "lucide-react";

export interface GradingQuestionItem {
  id: string;
  order: number;
  sectionTitle: string;
  sectionPassage: string;
  questionType: string;
  maxScore: number;
  contentMarkdown: string;
  correctOption: string;
  explanationMarkdown: string;
}

export interface GradingEssayAnswer {
  text?: string;
  fileUrl?: string;
  fileName?: string;
  images: string[];
}

interface TeacherGradingFormProps {
  attemptId: string;
  quizId: string;
  gradingStatus: string;
  scaleMax: number;
  hasRubric: boolean;
  questions: GradingQuestionItem[];
  mcqAnswers: Record<string, string>;
  essayAnswers: Record<string, GradingEssayAnswer>;
  initialScores: Record<string, number>;
  initialComments: Record<string, string>;
  initialFeedback: string;
  initialAiDraft: AiAttemptGradingDraft | null;
  nextPendingStudentName: string | null;
}

function PublishSubmitButtons({
  isPublished,
  nextPendingStudentName,
  pending,
}: {
  isPublished: boolean;
  nextPendingStudentName: string | null;
  pending: boolean;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#8F2D22] px-5 py-3 text-center text-sm font-semibold text-[#FFFDF9] shadow-xs transition-colors hover:bg-[#732219] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-6"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {pending
            ? "Đang lưu & công bố điểm..."
            : isPublished
            ? "Cập nhật điểm & Nhận xét đã công bố"
            : "Duyệt & Công bố điểm cho học sinh"}
        </span>
      </button>
      {nextPendingStudentName && (
        <button
          type="submit"
          name="goNext"
          value="1"
          disabled={pending}
          className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#244F44] px-5 py-3 text-center text-sm font-semibold text-[#FFFDF9] shadow-xs transition-colors hover:bg-[#1B3D34] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          <span className="min-w-0 break-words">Duyệt, Công bố & Chấm tiếp ({nextPendingStudentName})</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function TeacherGradingForm({
  attemptId,
  quizId,
  gradingStatus,
  scaleMax,
  hasRubric,
  questions,
  mcqAnswers,
  essayAnswers,
  initialScores,
  initialComments,
  initialFeedback,
  initialAiDraft,
  nextPendingStudentName,
}: TeacherGradingFormProps) {
  const [scores, setScores] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const q of questions) {
      if (q.questionType === "ESSAY") {
        map[q.id] = String(initialScores[q.id] ?? 0);
      }
    }
    return map;
  });
  const [comments, setComments] = useState<Record<string, string>>(initialComments);
  const [teacherFeedback, setTeacherFeedback] = useState(initialFeedback);
  const [aiDraft, setAiDraft] = useState<AiAttemptGradingDraft | null>(initialAiDraft);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [savingGrade, setSavingGrade] = useState(false);

  const hasEssay = useMemo(
    () => questions.some((q) => q.questionType === "ESSAY"),
    [questions]
  );

  // Tự tính tổng điểm tạm tính theo thời gian thực khi cô chỉnh điểm từng câu
  const liveTotal = useMemo(() => {
    let earned = 0;
    let totalMax = 0;
    for (const q of questions) {
      totalMax += q.maxScore;
      if (q.questionType === "ESSAY") {
        const parsed = Number(scores[q.id]);
        const clamped = Math.max(
          0,
          Math.min(q.maxScore, Number.isFinite(parsed) ? parsed : 0)
        );
        earned += clamped;
      } else if (q.correctOption && mcqAnswers[q.id] === q.correctOption) {
        earned += q.maxScore;
      }
    }
    if (totalMax <= 0) return 0;
    if (hasEssay && totalMax <= 10) {
      return Math.round(earned * 100) / 100;
    }
    return Math.round(((earned / totalMax) * 10) * 10) / 10;
  }, [hasEssay, mcqAnswers, questions, scores]);

  const aiByQuestion = useMemo(() => {
    const map = new Map<string, AiAttemptGradingDraft["questions"][number]>();
    if (aiDraft) {
      for (const item of aiDraft.questions) {
        map.set(item.questionId, item);
      }
    }
    return map;
  }, [aiDraft]);

  function applyAiDraftToForm(draft: AiAttemptGradingDraft) {
    const nextScores: Record<string, string> = { ...scores };
    const nextComments: Record<string, string> = { ...comments };
    for (const item of draft.questions) {
      nextScores[item.questionId] = String(item.suggestedScore);
      nextComments[item.questionId] = item.comment;
    }
    setScores(nextScores);
    setComments(nextComments);
    if (draft.overallFeedback) {
      setTeacherFeedback(draft.overallFeedback);
    }
  }

  async function handleRunAiGrade() {
    setAiError(null);
    setAiNotice(null);
    setAiLoading(true);
    try {
      const res = await fetch(`/api/admin/attempts/${attemptId}/ai-grade`, {
        method: "POST",
      });
      let data: { error?: string; draft?: AiAttemptGradingDraft } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = {};
      }
      if (!res.ok) {
        const fallbackMsg =
          res.status === 504
            ? "AI chấm bài quá thời gian chờ. Cô vui lòng bấm chấm lại."
            : "Không thể chạy AI chấm sơ bộ.";
        setAiError(data.error || fallbackMsg);
      } else if (data.draft) {
        const draft = data.draft;
        setAiDraft(draft);
        // Nếu bài chưa công bố điểm, tự động điền luôn bản nháp AI vào ô chấm để cô rà soát nhanh
        if (gradingStatus === "PENDING_REVIEW") {
          applyAiDraftToForm(draft);
        }
        setAiNotice(
          `AI đã chấm nháp xong (${
            draft.rubricUsed ? "bám sát Barem đã tải lên" : "theo hướng dẫn câu & chuẩn Ngữ văn"
          }${
            draft.pdfReadFromDrive ? ", đã đọc trực tiếp file PDF bài làm trên Drive" : ""
          }). Học sinh CHƯA thấy điểm này — cô hãy kiểm tra, chỉnh sửa nếu cần rồi bấm "Duyệt & Công bố điểm".`
        );
      } else {
        setAiError("Phản hồi từ máy chủ không chứa bản nháp chấm điểm. Vui lòng thử lại.");
      }
    } catch {
      setAiError("Lỗi kết nối khi gọi AI chấm bài. Vui lòng thử lại.");
    } finally {
      setAiLoading(false);
    }
  }

  const isPublished = gradingStatus === "GRADED";

  return (
    <div className="space-y-5">
      {/* Thanh AI Trợ giảng chấm sơ bộ + Tổng điểm trực tiếp */}
      {hasEssay && (
        <section className="editorial-card rounded-2xl border-l-4 border-l-[#244F44] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#1C1917]">
                  <Sparkles className="h-5 w-5 text-[#244F44]" aria-hidden="true" />
                  AI Trợ giảng chấm sơ bộ (Giáo viên duyệt trước khi công bố)
                </h2>
                {isPublished ? (
                  <span className="rounded-full border border-[#244F44]/25 bg-[#EAF2EF] px-2.5 py-0.5 text-[11px] font-bold text-[#244F44]">
                    Đã công bố điểm cho học sinh
                  </span>
                ) : (
                  <span className="rounded-full border border-amber-300/70 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    Chưa công bố (Học sinh đang thấy &quot;Chờ cô chấm&quot;)
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-[#57534E]">
                {hasRubric ? (
                  <span className="inline-flex items-center gap-1 font-medium text-[#244F44]">
                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Đề đã có Barem chấm — AI sẽ đối chiếu từng ý theo Barem của cô.
                  </span>
                ) : (
                  <span>
                    Đề chưa tải file Barem chung (AI sẽ chấm theo hướng dẫn từng câu).{" "}
                    <Link
                      href={`/quan-tri/de-thi/${quizId}`}
                      className="font-semibold text-[#8F2D22] underline-offset-2 hover:underline"
                    >
                      Tải file Barem tại đây →
                    </Link>
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5DCCB] bg-[#FAF6EE] px-4 py-2 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                Tổng điểm tạm tính
              </p>
              <p className="font-display text-2xl font-bold text-[#8F2D22]">
                {formatScore(liveTotal)} / {scaleMax}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRunAiGrade()}
              disabled={aiLoading}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#244F44] px-4 py-2 text-xs font-semibold text-[#FFFDF9] shadow-xs transition-colors hover:bg-[#1B3D34] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  AI đang đọc bài & đối chiếu Barem...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {aiDraft ? "AI chấm lại theo Barem" : "AI chấm sơ bộ theo Barem"}
                </>
              )}
            </button>

            {aiDraft && (
              <button
                type="button"
                onClick={() => {
                  applyAiDraftToForm(aiDraft);
                  setAiNotice(
                    "Đã điền toàn bộ điểm và nhận xét gợi ý từ AI vào các ô chấm bên dưới. Cô có thể chỉnh sửa lại trước khi bấm Duyệt & Công bố."
                  );
                }}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:border-[#B8925A] hover:bg-[#F5EFE3]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#8F2D22]" aria-hidden="true" />
                Điền gợi ý AI ({formatScore(aiDraft.suggestedTotalScore)}/{aiDraft.scaleMax}đ) vào ô chấm
              </button>
            )}
          </div>

          {aiError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{aiError}</span>
            </div>
          )}

          {aiNotice && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]" aria-hidden="true" />
              <span>{aiNotice}</span>
            </div>
          )}
        </section>
      )}

      {/* Form duyệt điểm & công bố chính thức cho học sinh */}
      <AdminActionForm
        action={gradeEssayAttempt}
        successMessage="Đã lưu & công bố điểm chính thức cho học sinh!"
        pendingMessage="Đang lưu điểm & công bố cho học sinh..."
        showInlineStatus
        onPendingChange={setSavingGrade}
        className="space-y-5"
      >
        <input type="hidden" name="attemptId" value={attemptId} />

        {groupQuestionsBySection(questions).map((group, gIdx) => (
          <div
            key={gIdx}
            className={`space-y-4 ${
              group.sectionTitle || group.sectionPassage
                ? "rounded-3xl border-2 border-[#D8CEC0] bg-[#FFFDF9] p-3 sm:p-5"
                : ""
            }`}
          >
            {(group.sectionTitle || group.sectionPassage) && (
              <div className="rounded-2xl border border-[#EFE8DD] bg-[#FAF3E9] p-4">
                {group.sectionTitle && (
                  <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#8F2D22]">
                    <BookOpenText className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {group.sectionTitle}
                  </h2>
                )}
                {group.sectionPassage && (
                  <MarkdownRenderer content={group.sectionPassage} className="mt-2 text-sm" />
                )}
              </div>
            )}

            {group.items.map(({ question: q, globalIndex }, localIdx) => {
              const mcqAns = mcqAnswers[q.id];
              const essayAns = essayAnswers[q.id] ?? { images: [] };
              const aiItem = aiByQuestion.get(q.id);

              return (
                <section
                  key={q.id}
                  className="editorial-card rounded-2xl p-3.5 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#F3ECE1] px-2.5 py-0.5 text-xs font-bold text-[#8F2D22]">
                        Câu {group.sectionTitle ? localIdx + 1 : globalIndex + 1}
                      </span>
                      <span className="text-xs font-semibold text-[#57534E]">
                        ({q.questionType === "ESSAY" ? "Tự luận / Đọc hiểu" : "Trắc nghiệm"} • Tối đa{" "}
                        {q.maxScore} điểm)
                      </span>
                    </div>

                    {q.questionType === "MCQ" &&
                      (mcqAns === q.correctOption ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#244F44]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Đúng ({q.maxScore}đ)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                          <XCircle className="h-4 w-4" aria-hidden="true" /> Sai (Chọn: {mcqAns || "—"}, Đáp án:{" "}
                          {q.correctOption})
                        </span>
                      ))}
                  </div>

                  <div className="mt-2 text-sm">
                    <MarkdownRenderer content={q.contentMarkdown} />
                  </div>

                  {q.questionType === "ESSAY" && (
                    <div className="mt-4 space-y-3">
                      <div className="rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-4 text-sm">
                        <p className="text-xs font-bold uppercase text-[#57534E]">
                          Bài làm của học sinh:
                        </p>
                        {essayAns.text ? (
                          <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-[#1C1917]">
                            {essayAns.text}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs italic text-[#78716C]">
                            (Học sinh không gõ văn bản — xem ảnh bên dưới hoặc file PDF tổng hợp ở trên)
                          </p>
                        )}

                        {essayAns.fileUrl &&
                          (() => {
                            const driveId = extractDriveFileId(essayAns.fileUrl);
                            return (
                              <div className="mt-3 space-y-2">
                                <a
                                  href={essayAns.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-full items-center gap-1.5 break-all rounded-lg bg-[#244F44] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3D34]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>Mở file bài làm: {essayAns.fileName || "Xem trên Google Drive"}</span>
                                </a>
                                {driveId && (
                                  <iframe
                                    src={getDrivePreviewUrl(driveId)}
                                    title={`Xem trước bài làm câu ${globalIndex + 1}`}
                                    className="h-96 w-full rounded-xl border border-[#D8CEC0] bg-white"
                                  />
                                )}
                              </div>
                            );
                          })()}

                        {essayAns.images.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-medium text-[#57534E]">
                              Ảnh bài viết tay ({essayAns.images.length} trang):
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              {essayAns.images.map((src, imgIdx) => (
                                <div key={imgIdx} className="space-y-1">
                                  {essayAns.images.length > 1 && (
                                    <p className="text-[11px] font-semibold text-[#57534E]">
                                      Trang {imgIdx + 1}
                                    </p>
                                  )}
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={src}
                                    alt={`Bài viết tay câu ${globalIndex + 1} trang ${imgIdx + 1}`}
                                    className="max-h-[500px] max-w-full rounded-xl border border-[#D8CEC0] object-contain"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {q.explanationMarkdown && (
                        <div className="rounded-xl border border-[#244F44]/20 bg-[#EAF2EF]/60 p-3 text-xs text-[#292524]">
                          <strong className="text-[#244F44]">Barem / Hướng dẫn riêng câu này:</strong>{" "}
                          {q.explanationMarkdown}
                        </div>
                      )}

                      {/* Hộp phân tích nháp của AI — chỉ hiển thị nội bộ cho Giáo viên */}
                      {aiItem && (
                        <div className="rounded-xl border border-[#B8925A]/50 bg-[#FDF9F0] p-3.5 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#8F2D22]">
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              Gợi ý từ AI Trợ giảng (chỉ giáo viên thấy):{" "}
                              <span className="rounded-md bg-[#8F2D22] px-2 py-0.5 text-white">
                                {formatScore(aiItem.suggestedScore)} / {q.maxScore} điểm
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setScores((prev) => ({
                                  ...prev,
                                  [q.id]: String(aiItem.suggestedScore),
                                }));
                                setComments((prev) => ({
                                  ...prev,
                                  [q.id]: aiItem.comment,
                                }));
                              }}
                              className="cursor-pointer font-semibold text-[#244F44] hover:underline"
                            >
                              Áp dụng câu này
                            </button>
                          </div>

                          {aiItem.matchedPoints.length > 0 && (
                            <div>
                              <p className="font-semibold text-[#244F44]">✓ Ý đã đạt theo barem:</p>
                              <ul className="mt-0.5 list-disc pl-4 text-[#292524] space-y-0.5">
                                {aiItem.matchedPoints.map((pt, idx) => (
                                  <li key={idx}>{pt}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {aiItem.missingPoints.length > 0 && (
                            <div>
                              <p className="font-semibold text-amber-900">
                                ⚠ Ý còn thiếu / cần lưu ý:
                              </p>
                              <ul className="mt-0.5 list-disc pl-4 text-[#292524] space-y-0.5">
                                {aiItem.missingPoints.map((pt, idx) => (
                                  <li key={idx}>{pt}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="grid gap-3 rounded-xl border border-[#E4DBCE] bg-[#FFFDF9] p-3.5 sm:grid-cols-4">
                        <div className="min-w-0">
                          <label className="block text-xs font-bold text-[#8F2D22]">
                            Điểm giáo viên chốt (0 – {q.maxScore})
                          </label>
                          <input
                            name={`score_${q.id}`}
                            type="number"
                            step="0.25"
                            min="0"
                            max={q.maxScore}
                            value={scores[q.id] ?? "0"}
                            onChange={(e) =>
                              setScores((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            className="mt-1 w-full min-w-0 rounded-lg border border-[#D3C5AE] bg-white px-3 py-2 text-sm font-bold text-[#1C1917]"
                          />
                        </div>
                        <div className="min-w-0 sm:col-span-3">
                          <label className="block text-xs font-semibold text-[#4A433C]">
                            Nhận xét riêng câu này gửi học sinh (tùy chọn)
                          </label>
                          <textarea
                            name={`comment_${q.id}`}
                            rows={2}
                            value={comments[q.id] ?? ""}
                            onChange={(e) =>
                              setComments((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            placeholder="Ví dụ: Diễn đạt giàu cảm xúc, cần bổ sung thêm dẫn chứng..."
                            className="mt-1 w-full min-w-0 rounded-lg border border-[#D3C5AE] bg-white px-3 py-2 text-sm leading-relaxed text-[#1C1917]"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ))}

        <section className="editorial-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-bold text-[#1C1917]">
              Nhận xét chung của giáo viên cho toàn bài
            </label>
            <span className="rounded-lg border border-[#E5DCCB] bg-[#FAF6EE] px-3 py-1 text-xs font-bold text-[#8F2D22]">
              Tổng điểm sẽ công bố: {formatScore(liveTotal)} / {scaleMax} điểm
            </span>
          </div>
          <textarea
            name="teacherFeedback"
            rows={4}
            value={teacherFeedback}
            onChange={(e) => setTeacherFeedback(e.target.value)}
            placeholder="Khen ngợi điểm mạnh và nhắc nhở kỹ năng cần cải thiện cho học sinh..."
            className="mt-2 w-full rounded-xl border border-[#D3C5AE] bg-[#FAF6EE] p-3 text-sm leading-relaxed text-[#1C1917] focus:border-[#8F2D22] focus:bg-white focus:outline-none"
          />
          <p className="mt-2 text-xs text-[#57534E]">
            Chỉ khi bấm nút bên dưới, điểm và lời nhận xét mới được chuyển sang trạng thái{" "}
            <strong>Đã chấm (GRADED)</strong> và hiển thị cho học sinh.
          </p>
          <PublishSubmitButtons
            isPublished={isPublished}
            nextPendingStudentName={nextPendingStudentName}
            pending={savingGrade}
          />
        </section>
      </AdminActionForm>
    </div>
  );
}
