import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { gradeEssayAttempt } from "@/app/quan-tri/actions";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { extractDriveFileId, getDrivePreviewUrl } from "@/lib/gdrive";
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
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  ExternalLink,
  Save,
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

export default async function TeacherGradeAttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;

  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      user: { include: { classGroup: true } },
      quiz: {
        include: { questions: { orderBy: { order: "asc" } } },
      },
    },
  });

  if (!attempt || attempt.status !== "SUBMITTED") notFound();

  // Tìm bài tự luận tiếp theo đang chờ chấm (ưu tiên cùng đề trước)
  const nextPendingAttempt =
    (await prisma.quizAttempt.findFirst({
      where: {
        id: { not: attempt.id },
        quizId: attempt.quizId,
        status: "SUBMITTED",
        gradingStatus: "PENDING_REVIEW",
      },
      orderBy: { submittedAt: "asc" },
      select: { id: true, user: { select: { fullName: true } } },
    })) ??
    (await prisma.quizAttempt.findFirst({
      where: {
        id: { not: attempt.id },
        status: "SUBMITTED",
        gradingStatus: "PENDING_REVIEW",
      },
      orderBy: { submittedAt: "asc" },
      select: { id: true, user: { select: { fullName: true } } },
    }));

  const scaleMax = getQuizScaleMax(attempt.quiz.questions);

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

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/quan-tri/thong-ke?quizId=${attempt.quizId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B3B2E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Bảng điểm & Thống kê
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
              Chấm bài: {attempt.user.fullName}
            </h1>
            <p className="mt-1 text-sm text-[#6B635B]">
              {attempt.quiz.title} • {attempt.user.classGroup?.name ?? "Chưa phân lớp"} • Nộp lúc{" "}
              {formatDateTimeVN(attempt.submittedAt)} ({formatDuration(attempt.durationSeconds)})
            </p>
          </div>
          <div className="rounded-2xl border border-[#E4DBCE] bg-white px-4 py-2.5 text-right">
            <p className="text-[11px] uppercase text-[#6B635B]">Điểm hiện tại</p>
            <p className="font-display text-2xl font-bold text-[#8F2D22]">
              {attempt.gradingStatus === "PENDING_REVIEW"
                ? "Chờ chấm"
                : `${formatScore(attempt.score)} / ${scaleMax}`}
            </p>
          </div>
        </div>
      </div>

      {attempt.submissionPdfUrl && (() => {
        const pdfDriveId = extractDriveFileId(attempt.submissionPdfUrl);
        return (
          <section className="rounded-2xl border-2 border-[#2F5D50]/30 bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-literary text-base font-bold text-[#2F5D50]">
                  File PDF Bài làm tổng hợp cả đề (Google Drive)
                </h2>
                <p className="text-xs text-[#6B635B]">
                  Toàn bộ chữ gõ, đáp án trắc nghiệm, ảnh chụp viết tay và file PDF học sinh gửi đã được gộp chung vào 1 file duy nhất.
                </p>
              </div>
              <a
                href={attempt.submissionPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#244A3F]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Mở PDF trên Google Drive
              </a>
            </div>
            {pdfDriveId && (
              <iframe
                src={getDrivePreviewUrl(pdfDriveId)}
                title="Xem trước bài làm tổng hợp PDF"
                className="h-[540px] w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2]"
              />
            )}
          </section>
        );
      })()}

      {attempt.quiz.passageMarkdown.trim() && (
        <section className="rounded-2xl border border-[#E8E1D5] bg-[#FFFDF9] p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#9B3B2E]">
            <BookOpenText className="h-4 w-4" /> Ngữ liệu Đọc hiểu
          </h2>
          <MarkdownRenderer content={attempt.quiz.passageMarkdown} className="mt-2 text-sm" />
        </section>
      )}

      <form action={gradeEssayAttempt} className="space-y-5">
        <input type="hidden" name="attemptId" value={attempt.id} />

        {groupQuestionsBySection(attempt.quiz.questions).map((group, gIdx) => (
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
                  className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#F3ECE1] px-2.5 py-0.5 text-xs font-bold text-[#9B3B2E]">
                        Câu {group.sectionTitle ? localIdx + 1 : globalIndex + 1}
                      </span>
                      <span className="text-xs font-semibold text-[#6B635B]">
                        ({q.questionType === "ESSAY" ? "Tự luận / Đọc hiểu" : "Trắc nghiệm"} • Tối đa{" "}
                        {q.maxScore} điểm)
                      </span>
                    </div>

                    {q.questionType === "MCQ" &&
                      (ans === q.correctOption ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2F5D50]">
                          <CheckCircle2 className="h-4 w-4" /> Đúng ({q.maxScore}đ)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
                          <XCircle className="h-4 w-4" /> Sai (Chọn: {String(ans || "—")}, Đáp án:{" "}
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
                        <p className="text-xs font-bold uppercase text-[#6B635B]">
                          Bài làm của học sinh:
                        </p>
                        {essayAns.text ? (
                          <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#1F2421]">
                            {essayAns.text}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs italic text-[#8C837A]">
                            (Học sinh không gõ văn bản)
                          </p>
                        )}

                        {essayAns.fileUrl && (() => {
                          const driveId = extractDriveFileId(essayAns.fileUrl);
                          return (
                            <div className="mt-3 space-y-2">
                              <a
                                href={essayAns.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F5D50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#244A3F]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Mở file bài làm: {essayAns.fileName || "Xem trên Google Drive"}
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

                        {(() => {
                          const imgs = getEssayImageList(essayAns);
                          if (imgs.length === 0) return null;
                          return (
                            <div className="mt-3 space-y-2">
                              <p className="text-xs font-medium text-[#6B635B]">
                                Ảnh bài viết tay ({imgs.length} trang):
                              </p>
                              <div className="grid gap-3 sm:grid-cols-2">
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
                                      alt={`Bài viết tay câu ${globalIndex + 1} trang ${imgIdx + 1}`}
                                      className="max-h-[500px] rounded-xl border border-[#D8CEC0] object-contain"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {q.explanationMarkdown && (
                        <div className="rounded-xl border border-[#2F5D50]/20 bg-[#EDF5F2]/50 p-3 text-xs text-[#3A332C]">
                          <strong className="text-[#2F5D50]">Barem / Hướng dẫn chấm:</strong>{" "}
                          {q.explanationMarkdown}
                        </div>
                      )}

                      <div className="grid gap-3 rounded-xl border border-[#E4DBCE] bg-[#FFFDF9] p-3.5 sm:grid-cols-4">
                        <div>
                          <label className="block text-xs font-bold text-[#8F2D22]">
                            Chấm điểm (0 – {q.maxScore})
                          </label>
                          <input
                            name={`score_${q.id}`}
                            type="number"
                            step="0.25"
                            min="0"
                            max={q.maxScore}
                            defaultValue={graded?.score ?? 0}
                            className="mt-1 w-full rounded-lg border border-[#D8CEC0] bg-white px-3 py-2 text-sm font-bold"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-xs font-semibold text-[#4A433C]">
                            Nhận xét riêng câu này (tùy chọn)
                          </label>
                          <textarea
                            name={`comment_${q.id}`}
                            rows={2}
                            defaultValue={graded?.comment ?? ""}
                            placeholder="Ví dụ: Diễn đạt giàu cảm xúc, cần bổ sung thêm dẫn chứng..."
                            className="mt-1 w-full rounded-lg border border-[#D8CEC0] bg-white px-3 py-2 text-sm leading-relaxed"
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

        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <label className="block text-sm font-bold text-[#1F2421]">
            Nhận xét chung của giáo viên cho toàn bài
          </label>
          <textarea
            name="teacherFeedback"
            rows={3}
            defaultValue={attempt.teacherFeedback}
            placeholder="Khen ngợi điểm mạnh và nhắc nhở kỹ năng cần cải thiện cho học sinh..."
            className="mt-2 w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] p-3 text-sm focus:border-[#9B3B2E] focus:bg-white focus:outline-none"
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#8F2D22] px-6 py-3 text-sm font-semibold text-white hover:bg-[#732219]"
            >
              <Save className="h-4 w-4" />
              Lưu điểm & Gửi nhận xét cho học sinh
            </button>
            {nextPendingAttempt && (
              <button
                type="submit"
                name="goNext"
                value="1"
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#244F44] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1B3D34]"
              >
                <span>Lưu & Chấm tiếp ({nextPendingAttempt.user.fullName})</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      </form>
    </div>
  );
}
