import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

const GRACE_PERIOD_MS = 15 * 1000;

const essayAnswerSchema = z.object({
  text: z.string().max(30000).optional(),
  fileUrl: z.string().max(1000).optional(),
  imageDataUrl: z.string().max(900000).optional(),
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
    const body = await req.json();
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu nộp bài không hợp lệ" }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const attempt = await tx.quizAttempt.findFirst({
        where: {
          id: parsed.data.attemptId,
          userId: user.id,
          quizId,
        },
        include: {
          quiz: {
            include: { questions: { orderBy: { order: "asc" } } },
          },
        },
      });

      if (!attempt) {
        return { error: "Không tìm thấy phiên làm bài", status: 404 as const };
      }

      if (attempt.status === "SUBMITTED") {
        let savedAnswers: AnswerMap = {};
        try {
          savedAnswers = JSON.parse(attempt.answersJson);
        } catch {
          savedAnswers = {};
        }
        return {
          status: 200 as const,
          data: {
            attemptId: attempt.id,
            gradingStatus: attempt.gradingStatus,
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
          },
        };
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

      await tx.quizAttempt.update({
        where: { id: attempt.id },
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

      return {
        status: 200 as const,
        data: {
          attemptId: attempt.id,
          gradingStatus,
          score,
          correctCount,
          totalQuestions,
          mcqCount: mcqQuestions.length,
          essayCount: essayQuestions.length,
          durationSeconds,
          lateLocked: isLate,
          review,
        },
      };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Có lỗi xảy ra khi nộp bài. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}
