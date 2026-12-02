import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import {
  buildConsolidatedSubmissionPdf,
  uploadConsolidatedPdfToDrive,
  type AnyAnswerPayload,
} from "@/lib/submission-pdf";

const GRACE_PERIOD_MS = 15 * 1000;

const essayAnswerSchema = z.object({
  text: z.string().max(30000).optional(),
  fileUrl: z.string().max(1000).optional(),
  imageDataUrl: z.string().max(1500000).optional(),
  pdfDataUrl: z.string().max(6000000).optional(), // File PDF đính kèm (tối đa ~4MB gốc)
  fileName: z.string().max(255).optional(),
});

const answerValueSchema = z.union([
  z.enum(["A", "B", "C", "D"]),
  essayAnswerSchema,
]);

const submitSchema = z.object({
  attemptId: z.string().min(1),
  answers: z.record(z.string(), answerValueSchema),
});

type AnswerMap = Record<string, z.infer<typeof answerValueSchema>>;

function stripHeavyMediaForDb(answers: AnswerMap): AnswerMap {
  const cleaned: AnswerMap = {};
  for (const [k, v] of Object.entries(answers)) {
    if (typeof v === "string") {
      cleaned[k] = v;
    } else {
      cleaned[k] = {
        text: v.text,
        fileUrl: v.fileUrl,
        fileName: v.fileName,
      };
    }
  }
  return cleaned;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getActiveApiUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const { id: quizId } = await params;

  try {
    const body = await req.json();
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu nộp bài không hợp lệ" }, { status: 400 });
    }

    const attempt = await prisma.quizAttempt.findFirst({
      where: {
        id: parsed.data.attemptId,
        userId: user.id,
        quizId,
      },
      include: {
        user: { include: { classGroup: true } },
        quiz: {
          include: { questions: { orderBy: { order: "asc" } } },
        },
      },
    });

    if (!attempt) {
      return NextResponse.json({ error: "Không tìm thấy phiên làm bài" }, { status: 404 });
    }

    if (attempt.status === "SUBMITTED") {
      let savedAnswers: AnswerMap = {};
      try {
        savedAnswers = JSON.parse(attempt.answersJson);
      } catch {
        savedAnswers = {};
      }
      return NextResponse.json({
        attemptId: attempt.id,
        gradingStatus: attempt.gradingStatus,
        submissionPdfUrl: attempt.submissionPdfUrl,
        score: attempt.score,
        correctCount: attempt.correctCount,
        totalQuestions: attempt.totalQuestions,
        mcqCount: attempt.quiz.questions.filter((q) => q.questionType === "MCQ").length,
        essayCount: attempt.quiz.questions.filter((q) => q.questionType === "ESSAY").length,
        durationSeconds: attempt.durationSeconds,
        lateLocked: false,
        review: attempt.quiz.questions.map((q) => {
          const ans = savedAnswers[q.id];
          return {
            questionId: q.id,
            questionType: q.questionType,
            maxScore: q.maxScore,
            selectedOption: typeof ans === "string" ? ans : null,
            essayAnswer: typeof ans === "object" && ans !== null ? ans : null,
            correctOption: q.correctOption,
            isCorrect: q.questionType === "MCQ" ? ans === q.correctOption : null,
            explanationMarkdown: q.explanationMarkdown,
          };
        }),
      });
    }

    const now = new Date();
    const deadlineMs =
      attempt.startedAt.getTime() +
      attempt.quiz.durationMinutes * 60 * 1000 +
      GRACE_PERIOD_MS;
    const isLate = now.getTime() > deadlineMs;

    let finalAnswers: AnswerMap = parsed.data.answers;
    if (isLate) {
      try {
        finalAnswers = JSON.parse(attempt.answersJson);
      } catch {
        finalAnswers = {};
      }
    }

    const totalQuestions = attempt.quiz.questions.length;
    const mcqQuestions = attempt.quiz.questions.filter((q) => q.questionType === "MCQ");
    const essayQuestions = attempt.quiz.questions.filter((q) => q.questionType === "ESSAY");

    let correctCount = 0;
    let mcqEarned = 0;
    let totalMax = 0;

    const review = attempt.quiz.questions.map((q) => {
      totalMax += q.maxScore;
      const ans = finalAnswers[q.id];
      if (q.questionType === "MCQ") {
        const selected = typeof ans === "string" ? ans : null;
        const isCorrect = selected === q.correctOption;
        if (isCorrect) {
          correctCount += 1;
          mcqEarned += q.maxScore;
        }
        return {
          questionId: q.id,
          questionType: q.questionType,
          maxScore: q.maxScore,
          selectedOption: selected,
          essayAnswer: null,
          correctOption: q.correctOption,
          isCorrect,
          explanationMarkdown: q.explanationMarkdown,
        };
      }

      return {
        questionId: q.id,
        questionType: q.questionType,
        maxScore: q.maxScore,
        selectedOption: null,
        essayAnswer: typeof ans === "object" && ans !== null ? ans : null,
        correctOption: "",
        isCorrect: null,
        explanationMarkdown: q.explanationMarkdown,
      };
    });

    const hasEssay = essayQuestions.length > 0;
    const gradingStatus = hasEssay ? "PENDING_REVIEW" : "AUTO_GRADED";
    const score =
      totalMax > 0 ? Math.round(((mcqEarned / totalMax) * 10) * 10) / 10 : 0;

    const durationSeconds = Math.min(
      attempt.quiz.durationMinutes * 60,
      Math.max(0, Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1000))
    );

    // Tổng hợp toàn bộ đáp án + ảnh chụp + file PDF đính kèm thành 1 file PDF duy nhất và đẩy lên Google Drive
    let submissionPdfUrl = "";
    if (process.env.DRIVE_UPLOAD_WEBHOOK_URL?.trim() && process.env.DRIVE_UPLOAD_SECRET?.trim()) {
      try {
        const gradeVal =
          attempt.user.classGroup?.gradeLevel || attempt.quiz.targetGrade || "";
        const gradeFolder = gradeVal ? `Khối ${gradeVal}` : "Chưa phân khối";
        const classFolder =
          attempt.user.classGroup?.classCode ||
          attempt.user.classGroup?.name ||
          "Chưa phân lớp";

        const pdfBytes = await buildConsolidatedSubmissionPdf({
          quizTitle: attempt.quiz.title,
          studentName: attempt.user.fullName,
          studentUsername: attempt.user.username,
          gradeLabel: gradeFolder,
          classLabel: classFolder,
          submittedAt: now,
          questions: attempt.quiz.questions,
          answers: finalAnswers as Record<string, AnyAnswerPayload>,
        });

        const uploaded = await uploadConsolidatedPdfToDrive({
          pdfBytes,
          gradeFolder,
          classFolder,
          examTitle: attempt.quiz.title,
          studentName: attempt.user.fullName,
          studentUsername: attempt.user.username,
        });

        if (uploaded?.viewUrl) {
          submissionPdfUrl = uploaded.viewUrl;
        }
      } catch (pdfErr) {
        console.error("Không thể tổng hợp/đẩy file PDF lên Drive:", pdfErr);
      }
    }

    // Nếu đã đẩy thành công 1 file PDF tổng hợp lên Drive -> xóa base64 ảnh/PDF khỏi DB để Neon luôn siêu nhẹ
    const answersForDb = submissionPdfUrl
      ? stripHeavyMediaForDb(finalAnswers)
      : finalAnswers;

    await prisma.quizAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "SUBMITTED",
        gradingStatus,
        answersJson: JSON.stringify(answersForDb),
        submissionPdfUrl,
        score,
        correctCount,
        totalQuestions,
        durationSeconds,
        submittedAt: now,
      },
    });

    return NextResponse.json({
      attemptId: attempt.id,
      gradingStatus,
      submissionPdfUrl,
      score,
      correctCount,
      totalQuestions,
      mcqCount: mcqQuestions.length,
      essayCount: essayQuestions.length,
      durationSeconds,
      lateLocked: isLate,
      review,
    });
  } catch {
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi nộp bài. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}
