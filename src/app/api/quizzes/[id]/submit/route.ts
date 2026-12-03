import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import {
  canUserAccessQuiz,
  computeQuizScore,
  evaluateAnswerReveal,
  getQuizRevealMode,
} from "@/lib/quiz-access";
import {
  generateAndUploadSubmissionPdf,
  stripHeavyMediaFromAnswers,
  type AnyAnswerPayload,
} from "@/lib/submission-pdf";

const GRACE_PERIOD_MS = 15 * 1000;
const MAX_PAYLOAD_CHARS = 4_200_000;

const safeHttpUrlSchema = z
  .string()
  .max(1000)
  .refine((val) => val === "" || /^https?:\/\//i.test(val.trim()), {
    message: "Link đính kèm phải bắt đầu bằng http:// hoặc https://",
  })
  .optional();

const imageDataUrlSchema = z
  .string()
  .max(1_200_000)
  .refine((val) => val.startsWith("data:image/"), {
    message: "Ảnh đính kèm không hợp lệ",
  });

const pdfDataUrlSchema = z
  .string()
  .max(3_600_000)
  .refine((val) => val.startsWith("data:application/pdf;base64,"), {
    message: "Tệp PDF đính kèm không hợp lệ",
  });

const attachedPdfSchema = z.object({
  name: z.string().max(255),
  dataUrl: pdfDataUrlSchema,
});

const essayAnswerSchema = z.object({
  text: z.string().max(30000).optional(),
  fileUrl: safeHttpUrlSchema,
  imageDataUrl: imageDataUrlSchema.optional(),
  imageDataUrls: z.array(imageDataUrlSchema).max(6).optional(),
  pdfDataUrl: pdfDataUrlSchema.optional(), // Tương thích ngược bản cũ
  pdfFiles: z.array(attachedPdfSchema).max(4).optional(), // Hỗ trợ nhiều file PDF/câu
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
    const rawText = await req.text();
    if (rawText.length > MAX_PAYLOAD_CHARS) {
      return NextResponse.json(
        {
          error:
            "Tổng dung lượng ảnh/PDF bài làm quá lớn (> 4 MB). Hãy giảm bớt số trang ảnh hoặc dán link Google Drive.",
        },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawText);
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
          include: {
            course: {
              select: { isPublic: true, targetGrade: true, classGroupId: true },
            },
            questions: { orderBy: { order: "asc" } },
          },
        },
      },
    });

    if (!attempt) {
      return NextResponse.json({ error: "Không tìm thấy phiên làm bài" }, { status: 404 });
    }

    if (!canUserAccessQuiz(user, attempt.quiz)) {
      return NextResponse.json(
        { error: "Đề luyện tập này không thuộc lớp học của bạn" },
        { status: 403 }
      );
    }

    const now = new Date();
    const mcqQuestions = attempt.quiz.questions.filter((q) => q.questionType === "MCQ");
    const essayQuestions = attempt.quiz.questions.filter((q) => q.questionType === "ESSAY");
    const hasMcq = mcqQuestions.length > 0;
    const hasEssay = essayQuestions.length > 0;
    const totalMax = attempt.quiz.questions.reduce((sum, q) => sum + q.maxScore, 0);
    const revealMode = await getQuizRevealMode(attempt.quiz.id);

    const buildSubmittedResponse = async (paramsObj: {
      gradingStatus: string;
      submissionPdfUrl: string;
      score: number;
      correctCount: number;
      totalQuestions: number;
      durationSeconds: number;
      lateLocked: boolean;
      answersToReturn: AnswerMap;
    }) => {
      const submittedCount = await prisma.quizAttempt.count({
        where: { userId: user.id, quizId: attempt.quiz.id, status: "SUBMITTED" },
      });
      const { canReveal, reason } = evaluateAnswerReveal({
        userRole: user.role,
        mode: revealMode,
        gradingStatus: paramsObj.gradingStatus,
        hasEssay,
        closeAt: attempt.quiz.closeAt,
        submittedCount,
        maxAttempts: attempt.quiz.maxAttempts,
        now,
      });
      const { scaleMax } = computeQuizScore({ earned: 0, totalMax, hasEssay });

      // Không trả link PDF cho học sinh nếu đề có MCQ và đang khóa đáp án (vì PDF in đáp án đúng MCQ)
      const safeSubmissionPdfUrl =
        canReveal || !hasMcq ? paramsObj.submissionPdfUrl : "";

      const review = attempt.quiz.questions.map((q) => {
        const ans = paramsObj.answersToReturn[q.id];
        if (q.questionType === "MCQ") {
          const selected = typeof ans === "string" ? ans : null;
          return {
            questionId: q.id,
            questionType: q.questionType,
            maxScore: q.maxScore,
            selectedOption: selected,
            essayAnswer: null,
            correctOption: canReveal ? q.correctOption : "",
            isCorrect: canReveal ? selected === q.correctOption : null,
            explanationMarkdown: canReveal ? q.explanationMarkdown : "",
          };
        }

        const essayObj =
          typeof ans === "object" && ans !== null ? ans : null;
        const pdfNames = essayObj
          ? [
              ...(essayObj.pdfFiles?.map((p) => p.name) ?? []),
              ...(essayObj.pdfDataUrl ? [essayObj.fileName || "bai-lam.pdf"] : []),
            ]
          : [];

        // Không trả ngược chuỗi PDF base64 nặng trong JSON response (tránh vượt giới hạn 4.5MB response của Vercel)
        const lightEssayAnswer = essayObj
          ? {
              text: essayObj.text,
              fileUrl: essayObj.fileUrl,
              imageDataUrl: safeSubmissionPdfUrl ? undefined : essayObj.imageDataUrl,
              imageDataUrls: safeSubmissionPdfUrl ? undefined : essayObj.imageDataUrls,
              fileName: essayObj.fileName,
              pdfFileNames: pdfNames.length > 0 ? pdfNames : undefined,
            }
          : null;

        return {
          questionId: q.id,
          questionType: q.questionType,
          maxScore: q.maxScore,
          selectedOption: null,
          essayAnswer: lightEssayAnswer,
          correctOption: "",
          isCorrect: null,
          explanationMarkdown: canReveal ? q.explanationMarkdown : "",
        };
      });

      return NextResponse.json({
        attemptId: attempt.id,
        gradingStatus: paramsObj.gradingStatus,
        submissionPdfUrl: safeSubmissionPdfUrl,
        score: paramsObj.score,
        scaleMax,
        correctCount: paramsObj.correctCount,
        totalQuestions: paramsObj.totalQuestions,
        mcqCount: mcqQuestions.length,
        essayCount: essayQuestions.length,
        durationSeconds: paramsObj.durationSeconds,
        lateLocked: paramsObj.lateLocked,
        answersRevealed: canReveal,
        revealReason: reason,
        review,
      });
    };

    if (attempt.status === "SUBMITTED") {
      let savedAnswers: AnswerMap = {};
      try {
        savedAnswers = JSON.parse(attempt.answersJson);
      } catch {
        savedAnswers = {};
      }
      return buildSubmittedResponse({
        gradingStatus: attempt.gradingStatus,
        submissionPdfUrl: attempt.submissionPdfUrl,
        score: attempt.score,
        correctCount: attempt.correctCount,
        totalQuestions: attempt.totalQuestions,
        durationSeconds: attempt.durationSeconds,
        lateLocked: false,
        answersToReturn: savedAnswers,
      });
    }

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
    let correctCount = 0;
    let mcqEarned = 0;

    for (const q of attempt.quiz.questions) {
      const ans = finalAnswers[q.id];
      if (q.questionType === "MCQ" && ans === q.correctOption) {
        correctCount += 1;
        mcqEarned += q.maxScore;
      }
    }

    const gradingStatus = hasEssay ? "PENDING_REVIEW" : "AUTO_GRADED";
    const { score } = computeQuizScore({
      earned: mcqEarned,
      totalMax,
      hasEssay,
    });

    const durationSeconds = Math.min(
      attempt.quiz.durationMinutes * 60,
      Math.max(0, Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1000))
    );

    // Chốt nguyên tử status = SUBMITTED trước để tránh race condition khi nộp trùng / hết giờ
    const claimed = await prisma.quizAttempt.updateMany({
      where: { id: attempt.id, status: "IN_PROGRESS" },
      data: {
        status: "SUBMITTED",
        gradingStatus,
        answersJson: JSON.stringify(finalAnswers),
        score,
        correctCount,
        totalQuestions,
        durationSeconds,
        submittedAt: now,
      },
    });

    if (claimed.count === 0) {
      const fresh = await prisma.quizAttempt.findUnique({ where: { id: attempt.id } });
      if (!fresh) {
        return NextResponse.json({ error: "Không tìm thấy phiên làm bài" }, { status: 404 });
      }
      let freshAnswers: AnswerMap = {};
      try {
        freshAnswers = JSON.parse(fresh.answersJson);
      } catch {
        freshAnswers = {};
      }
      return buildSubmittedResponse({
        gradingStatus: fresh.gradingStatus,
        submissionPdfUrl: fresh.submissionPdfUrl,
        score: fresh.score,
        correctCount: fresh.correctCount,
        totalQuestions: fresh.totalQuestions,
        durationSeconds: fresh.durationSeconds,
        lateLocked: isLate,
        answersToReturn: freshAnswers,
      });
    }

    // Tổng hợp PDF và đẩy lên Google Drive sau khi đã chốt bài an toàn trong DB
    const submissionPdfUrl = await generateAndUploadSubmissionPdf({
      quizTitle: attempt.quiz.title,
      quizTargetGrade: attempt.quiz.targetGrade,
      studentName: attempt.user.fullName,
      studentUsername: attempt.user.username,
      classGroup: attempt.user.classGroup,
      submittedAt: now,
      questions: attempt.quiz.questions,
      answers: finalAnswers as Record<string, AnyAnswerPayload>,
    });

    if (submissionPdfUrl) {
      await prisma.quizAttempt.update({
        where: { id: attempt.id },
        data: {
          submissionPdfUrl,
          answersJson: JSON.stringify(
            stripHeavyMediaFromAnswers(finalAnswers as Record<string, AnyAnswerPayload>)
          ),
        },
      });
    }

    return buildSubmittedResponse({
      gradingStatus,
      submissionPdfUrl,
      score,
      correctCount,
      totalQuestions,
      durationSeconds,
      lateLocked: isLate,
      answersToReturn: finalAnswers,
    });
  } catch {
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi nộp bài. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}
