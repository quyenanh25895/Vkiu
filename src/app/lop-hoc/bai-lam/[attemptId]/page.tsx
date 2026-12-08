import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-guard";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { extractDriveFileId, getDrivePreviewUrl } from "@/lib/gdrive";
import {
  evaluateAnswerReveal,
  getQuizRevealMode,
} from "@/lib/quiz-access";
import { getEssayImageList } from "@/lib/submission-pdf";
import {
  formatDateTimeVN,
  formatDuration,
  formatScore,
  getQuizScaleMax,
  groupQuestionsBySection,
} from "@/lib/utils";
import {
  ArrowLeft,
  BookOpenText,
  CheckCircle2,
  ExternalLink,
  MessageSquareQuote,
  XCircle,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface EssayAnswerData {
  text?: string;
  fileUrl?: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  fileName?: string;
}

export default async function StudentAttemptReviewPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const user = await requireAuth();
  const { attemptId } = await params;

  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: {
        include: { questions: { orderBy: { order: "asc" } } },
      },
    },
  });

  if (!attempt || attempt.status !== "SUBMITTED") {
    notFound();
  }

  // Chỉ cho phép chính học sinh nộp bài hoặc Giáo viên xem
  if (attempt.userId !== user.id && user.role !== "TEACHER") {
    redirect("/lop-hoc?denied=1");
  }

  let answers: Record<string, string | EssayAnswerData> = {};
  let essayScores: Record<string, { score: number; comment?: string }> = {};
  try {
    answers = JSON.parse(attempt.answersJson);
  } catch {
    answers = {};
  }
  try {
    essayScores = JSON.parse(attempt.essayScoresJson);
  } catch {
    essayScores = {};
  }

  const [revealMode, submittedCount] = await Promise.all([
    getQuizRevealMode(attempt.quizId),
    prisma.quizAttempt.count({
      where: { userId: attempt.userId, quizId: attempt.quizId, status: "SUBMITTED" },
    }),
  ]);
  const hasMcq = attempt.quiz.questions.some((q) => q.questionType === "MCQ");
  const hasEssay = attempt.quiz.questions.some((q) => q.questionType === "ESSAY");
  const { canReveal, reason: revealReason } = evaluateAnswerReveal({
    userRole: user.role,
    mode: revealMode,
    gradingStatus: attempt.gradingStatus,
    hasEssay,
    closeAt: attempt.quiz.closeAt,
    submittedCount,
    maxAttempts: attempt.quiz.maxAttempts,
  });
  const scaleMax = getQuizScaleMax(attempt.quiz.questions);
  // Chỉ hiển thị file PDF tổng hợp nếu không chứa đáp án MCQ đang khóa
  const canShowSubmissionPdf = Boolean(attempt.submissionPdfUrl) && (canReveal || !hasMcq);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div>
          <Link
            href={`/lop-hoc/bai-tap/${attempt.quizId}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B3B2E] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại trang Đề luyện tập
          </Link>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E8E1D5] bg-white p-6 shadow-xs">
            <div>
              <span
                className={`inline-block rounded-full px-3 py-0.5 text-xs font-semibold ${
                  attempt.gradingStatus === "PENDING_REVIEW"
                    ? "bg-amber-100 text-amber-900"
                    : "bg-[#EDF5F2] text-[#2F5D50]"
                }`}
              >
                {attempt.gradingStatus === "PENDING_REVIEW"
                  ? "Đang chờ cô giáo chấm phần tự luận"
                  : "Đã chấm điểm hoàn tất"}
              </span>
              <h1 className="font-literary mt-2 text-2xl font-bold text-[#1F2421]">
                {attempt.quiz.title}
              </h1>
              <p className="mt-1 text-xs text-[#6B635B]">
                Nộp lúc {formatDateTimeVN(attempt.submittedAt)} • Thời gian làm:{" "}
                {formatDuration(attempt.durationSeconds)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4DBCE] bg-[#FAF7F2] px-5 py-3 text-center">
              <p className="text-[11px] uppercase text-[#6B635B]">Điểm số</p>
              <p className="font-literary text-3xl font-bold text-[#9B3B2E]">
                {attempt.gradingStatus === "PENDING_REVIEW"
                  ? "—"
                  : `${formatScore(attempt.score)} / ${scaleMax}`}
              </p>
            </div>
          </div>

          {!canReveal && revealReason && (
            <div className="mt-4 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              {revealReason}
            </div>
          )}
        </div>

        {/* File PDF tổng hợp cả đề trên Google Drive */}
        {canShowSubmissionPdf && (() => {
          const pdfDriveId = extractDriveFileId(attempt.submissionPdfUrl);
          return (
            <section className="rounded-2xl border border-[#2F5D50]/30 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-literary text-base font-bold text-[#2F5D50]">
                  Bản lưu PDF tổng hợp bài làm của bạn
                </h2>
                <a
                  href={attempt.submissionPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#244A3F]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Mở / Tải PDF
                </a>
              </div>
              {pdfDriveId && (
                <iframe
                  src={getDrivePreviewUrl(pdfDriveId)}
                  title="Xem trước bài làm PDF"
                  className="h-96 w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2]"
                />
              )}
            </section>
          );
        })()}

        {/* Nhận xét chung của giáo viên */}
        {attempt.teacherFeedback && (
          <section className="flex items-start gap-3 rounded-2xl border border-[#9B3B2E]/25 bg-[#FFFDF9] p-4 shadow-xs sm:p-5">
            <MessageSquareQuote className="mt-0.5 h-6 w-6 shrink-0 text-[#9B3B2E]" />
            <div className="min-w-0 flex-1">
              <h2 className="font-literary text-base font-bold text-[#9B3B2E]">
                Nhận xét chung của giáo viên
              </h2>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#2C2824]">
                {attempt.teacherFeedback}
              </p>
            </div>
          </section>
        )}

        {/* Ngữ liệu chung của đề */}
        {attempt.quiz.passageMarkdown.trim() && (
          <section className="rounded-2xl border border-[#E8E1D5] bg-[#FFFDF9] p-5 shadow-xs">
            <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#9B3B2E]">
              <BookOpenText className="h-4 w-4" /> Ngữ liệu Đọc hiểu
            </h2>
            <MarkdownRenderer
              content={attempt.quiz.passageMarkdown}
              className="mt-2 text-sm"
            />
          </section>
        )}

        {/* Chi tiết từng câu theo từng phần */}
        <div className="space-y-6">
          {groupQuestionsBySection(attempt.quiz.questions).map((group, gIdx) => (
            <div
              key={gIdx}
              className={`space-y-4 ${
                group.sectionTitle || group.sectionPassage
                  ? "rounded-3xl border-2 border-[#D8CEC0] bg-[#FFFDF9] p-3 sm:p-5"
                  : ""
              }`}
            >
              {(group.sectionTitle || group.sectionPassage) && (
                <div className="rounded-2xl border border-[#EFE8DD] bg-[#FAF3E9] p-3.5 sm:p-4">
                  {group.sectionTitle && (
                    <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#9B3B2E]">
                      <BookOpenText className="h-4 w-4 shrink-0" />
                      {group.sectionTitle}
                    </h2>
                  )}
                  {group.sectionPassage && (
                    <MarkdownRenderer
                      content={group.sectionPassage}
                      className="mt-2 text-sm"
                    />
                  )}
                </div>
              )}

              {group.items.map(({ question: q, globalIndex }, localIdx) => {
                const ans = answers[q.id];
                const essayAns: EssayAnswerData =
                  typeof ans === "object" && ans !== null ? ans : {};
                const graded = essayScores[q.id];

                return (
                  <section
                    key={q.id}
                    className="rounded-2xl border border-[#E8E1D5] bg-white p-3.5 shadow-xs sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#F3ECE1] px-2.5 py-0.5 text-xs font-bold text-[#9B3B2E]">
                          Câu {group.sectionTitle ? localIdx + 1 : globalIndex + 1}
                        </span>
                        <span className="text-xs text-[#6B635B]">
                          (Tối đa {q.maxScore} điểm)
                        </span>
                      </div>

                      {q.questionType === "MCQ" ? (
                        !canReveal ? (
                          <span className="rounded-full bg-[#F3ECE1] px-2.5 py-0.5 text-xs font-semibold text-[#57534E]">
                            Đã chọn: {typeof ans === "string" ? ans : "—"}
                          </span>
                        ) : ans === q.correctOption ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2F5D50]">
                            <CheckCircle2 className="h-4 w-4" /> Đúng (+{q.maxScore}đ)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
                            <XCircle className="h-4 w-4" /> Sai (Đáp án: {q.correctOption})
                          </span>
                        )
                      ) : graded !== undefined ? (
                        <span className="rounded-full bg-[#EDF5F2] px-3 py-0.5 text-xs font-bold text-[#2F5D50]">
                          Cô chấm: {graded.score} / {q.maxScore} điểm
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          Chờ chấm
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 text-sm sm:text-base">
                      <MarkdownRenderer content={q.contentMarkdown} />
                    </div>

                    {q.questionType === "MCQ" ? (
                      <div className="mt-3 space-y-2 text-sm">
                        {[
                          { key: "A", val: q.optionA },
                          { key: "B", val: q.optionB },
                          { key: "C", val: q.optionC },
                          { key: "D", val: q.optionD },
                        ].map((opt) => {
                          const isCorrect = canReveal && q.correctOption === opt.key;
                          const isWrongPick = canReveal && ans === opt.key && !isCorrect;
                          const isHiddenPick = !canReveal && ans === opt.key;
                          const cls = isCorrect
                            ? "border-[#2F5D50] bg-[#EDF5F2] font-semibold text-[#1F2421]"
                            : isWrongPick
                            ? "border-red-300 bg-red-50 text-red-800"
                            : isHiddenPick
                            ? "border-[#8F2D22] bg-[#8F2D22]/8 font-semibold text-[#1C1917]"
                            : "border-[#EFE8DD] bg-[#FAF7F2] text-[#4A433C]";
                          return (
                            <div key={opt.key} className={`rounded-xl border px-3.5 py-2 ${cls}`}>
                              <span className="font-bold">{opt.key}.</span> {opt.val}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-3 space-y-3">
                        <div className="rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-3.5 text-sm">
                          <p className="text-xs font-bold uppercase text-[#6B635B]">
                            Bài làm của bạn:
                          </p>
                          {essayAns.text ? (
                            <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-[#1F2421]">
                              {essayAns.text}
                            </p>
                          ) : (
                            <p className="mt-1 text-xs italic text-[#8C837A]">
                              (Không nhập văn bản)
                            </p>
                          )}

                          {essayAns.fileUrl && (
                            <a
                              href={essayAns.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D50] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Mở link file đáp án đã gửi
                            </a>
                          )}

                          {(() => {
                            const imgs = getEssayImageList(essayAns);
                            if (imgs.length === 0) return null;
                            return (
                              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                                {imgs.map((src, imgIdx) => (
                                  <div key={imgIdx} className="space-y-1">
                                    {imgs.length > 1 && (
                                      <p className="text-[11px] font-semibold text-[#6B635B]">
                                        Trang {imgIdx + 1}
                                      </p>
                                    )}
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={src}
                                      alt={`Ảnh bài làm câu ${globalIndex + 1} trang ${imgIdx + 1}`}
                                      className="max-h-96 max-w-full rounded-xl border border-[#D8CEC0] object-contain"
                                    />
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>

                        {graded?.comment && (
                          <div className="rounded-xl border border-[#9B3B2E]/25 bg-[#FFFDF9] p-3 text-xs text-[#2C2824]">
                            <strong className="text-[#9B3B2E]">Nhận xét riêng của cô:</strong>{" "}
                            <span className="whitespace-pre-wrap break-words">{graded.comment}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {canReveal && q.explanationMarkdown && (
                      <div className="mt-3 rounded-xl border border-[#2F5D50]/20 bg-[#EDF5F2]/50 p-3.5 text-sm">
                        <p className="text-xs font-bold uppercase text-[#2F5D50]">
                          {q.questionType === "ESSAY"
                            ? "Hướng dẫn chấm / Gợi ý đáp án"
                            : "Lời giải chi tiết"}
                        </p>
                        <MarkdownRenderer
                          content={q.explanationMarkdown}
                          className="mt-1 text-sm"
                        />
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
