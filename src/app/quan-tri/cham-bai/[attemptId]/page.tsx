import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  TeacherGradingForm,
  type GradingEssayAnswer,
} from "@/components/TeacherGradingForm";
import { getAttemptAiDraft, getQuizRubric } from "@/lib/ai-grading";
import { extractDriveFileId, getDrivePreviewUrl } from "@/lib/gdrive";
import { getEssayImageList } from "@/lib/submission-pdf";
import {
  formatDateTimeVN,
  formatDuration,
  formatScore,
  getQuizScaleMax,
} from "@/lib/utils";
import { ArrowLeft, BookOpenText, ExternalLink } from "lucide-react";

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
  await requireTeacher();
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

  const [nextPendingAttempt, quizRubric, initialAiDraft] = await Promise.all([
    prisma.quizAttempt
      .findFirst({
        where: {
          id: { not: attempt.id },
          quizId: attempt.quizId,
          status: "SUBMITTED",
          gradingStatus: "PENDING_REVIEW",
        },
        orderBy: { submittedAt: "asc" },
        select: { id: true, user: { select: { fullName: true } } },
      })
      .then(
        (sameQuiz) =>
          sameQuiz ??
          prisma.quizAttempt.findFirst({
            where: {
              id: { not: attempt.id },
              status: "SUBMITTED",
              gradingStatus: "PENDING_REVIEW",
            },
            orderBy: { submittedAt: "asc" },
            select: { id: true, user: { select: { fullName: true } } },
          })
      ),
    getQuizRubric(attempt.quizId),
    getAttemptAiDraft(attempt.id),
  ]);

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

  const mcqAnswers: Record<string, string> = {};
  const essayAnswers: Record<string, GradingEssayAnswer> = {};
  const initialScores: Record<string, number> = {};
  const initialComments: Record<string, string> = {};

  for (const q of attempt.quiz.questions) {
    const raw = answers[q.id];
    if (q.questionType === "MCQ") {
      mcqAnswers[q.id] = typeof raw === "string" ? raw : "";
    } else {
      const obj: EssayAnswerData =
        typeof raw === "object" && raw !== null ? raw : {};
      essayAnswers[q.id] = {
        text: obj.text,
        fileUrl: obj.fileUrl,
        fileName: obj.fileName,
        images: getEssayImageList(obj),
      };
      // Nếu giáo viên đã chấm trước đó -> dùng điểm giáo viên; nếu chưa chấm nhưng có bản nháp AI -> điền sẵn bản nháp AI để review
      const teacherGraded = essayScores[q.id];
      const aiSuggestion = initialAiDraft?.questions.find(
        (item) => item.questionId === q.id
      );
      if (teacherGraded !== undefined) {
        initialScores[q.id] = teacherGraded.score;
        initialComments[q.id] = teacherGraded.comment ?? "";
      } else if (aiSuggestion && attempt.gradingStatus === "PENDING_REVIEW") {
        initialScores[q.id] = aiSuggestion.suggestedScore;
        initialComments[q.id] = aiSuggestion.comment;
      } else {
        initialScores[q.id] = 0;
        initialComments[q.id] = "";
      }
    }
  }

  const initialFeedback =
    attempt.teacherFeedback ||
    (attempt.gradingStatus === "PENDING_REVIEW"
      ? initialAiDraft?.overallFeedback ?? ""
      : "");

  const scaleMax = getQuizScaleMax(attempt.quiz.questions);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/quan-tri/thong-ke?quizId=${attempt.quizId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F2D22] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Quay lại Bảng điểm & Thống kê
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#1C1917] sm:text-3xl">
              Chấm bài: {attempt.user.fullName}
            </h1>
            <p className="mt-1 text-sm text-[#57534E]">
              {attempt.quiz.title} • {attempt.user.classGroup?.name ?? "Chưa phân lớp"} • Nộp lúc{" "}
              {formatDateTimeVN(attempt.submittedAt)} ({formatDuration(attempt.durationSeconds)})
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5DCCB] bg-[#FFFDF9] px-4 py-2.5 text-right">
            <p className="text-[11px] uppercase text-[#57534E]">Trạng thái công bố</p>
            <p className="font-display text-xl font-bold text-[#8F2D22]">
              {attempt.gradingStatus === "PENDING_REVIEW"
                ? "Chờ cô duyệt"
                : `${formatScore(attempt.score)} / ${scaleMax}`}
            </p>
          </div>
        </div>
      </div>

      {attempt.submissionPdfUrl &&
        (() => {
          const pdfDriveId = extractDriveFileId(attempt.submissionPdfUrl);
          return (
            <section className="space-y-3 rounded-2xl border-2 border-[#244F44]/30 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#244F44]">
                    File PDF Bài làm tổng hợp cả đề (Google Drive)
                  </h2>
                  <p className="text-xs text-[#57534E]">
                    Toàn bộ chữ gõ, đáp án trắc nghiệm, ảnh chụp viết tay và file PDF học sinh gửi đã được gộp chung vào 1 file duy nhất.
                  </p>
                </div>
                <a
                  href={attempt.submissionPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#244F44] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B3D34]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Mở PDF trên Google Drive
                </a>
              </div>
              {pdfDriveId && (
                <iframe
                  src={getDrivePreviewUrl(pdfDriveId)}
                  title="Xem trước bài làm tổng hợp PDF"
                  className="h-80 w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] sm:h-[540px]"
                />
              )}
            </section>
          );
        })()}

      {attempt.quiz.passageMarkdown.trim() && (
        <section className="editorial-card rounded-2xl p-5">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[#8F2D22]">
            <BookOpenText className="h-4 w-4" aria-hidden="true" /> Ngữ liệu Đọc hiểu
          </h2>
          <MarkdownRenderer content={attempt.quiz.passageMarkdown} className="mt-2 text-sm" />
        </section>
      )}

      <TeacherGradingForm
        key={attempt.id}
        attemptId={attempt.id}
        quizId={attempt.quizId}
        gradingStatus={attempt.gradingStatus}
        scaleMax={scaleMax}
        hasRubric={quizRubric.trim().length > 0}
        questions={attempt.quiz.questions.map((q) => ({
          id: q.id,
          order: q.order,
          sectionTitle: q.sectionTitle,
          sectionPassage: q.sectionPassage,
          questionType: q.questionType,
          maxScore: q.maxScore,
          contentMarkdown: q.contentMarkdown,
          correctOption: q.correctOption,
          explanationMarkdown: q.explanationMarkdown,
        }))}
        mcqAnswers={mcqAnswers}
        essayAnswers={essayAnswers}
        initialScores={initialScores}
        initialComments={initialComments}
        initialFeedback={initialFeedback}
        initialAiDraft={initialAiDraft}
        nextPendingStudentName={nextPendingAttempt?.user.fullName ?? null}
      />
    </div>
  );
}
