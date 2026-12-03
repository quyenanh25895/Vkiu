import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { canUserAccessQuiz, computeQuizScore } from "@/lib/quiz-access";
import {
  generateAndUploadSubmissionPdf,
  stripHeavyMediaFromAnswers,
  type AnyAnswerPayload,
} from "@/lib/submission-pdf";

const GRACE_PERIOD_MS = 15 * 1000;

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getActiveApiUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const { id: quizId } = await params;

  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: {
      course: {
        select: { isPublic: true, targetGrade: true, classGroupId: true },
      },
      questions: { orderBy: { order: "asc" } },
    },
  });

  if (!quiz) {
    return NextResponse.json({ error: "Không tìm thấy đề luyện tập" }, { status: 404 });
  }

  // Kiểm tra phân quyền Khối/Mã lớp trước khi cho bắt đầu làm bài
  if (!canUserAccessQuiz(user, quiz)) {
    return NextResponse.json(
      { error: "Đề luyện tập này không thuộc lớp học của bạn" },
      { status: 403 }
    );
  }

  const now = new Date();
  if (quiz.openAt && now < quiz.openAt) {
    return NextResponse.json({ error: "Đề luyện tập chưa đến giờ mở" }, { status: 403 });
  }
  if (quiz.closeAt && now > quiz.closeAt) {
    return NextResponse.json({ error: "Đề luyện tập đã đóng" }, { status: 403 });
  }

  // Kiểm tra xem có lượt IN_PROGRESS đang làm dở không
  const activeAttempt = await prisma.quizAttempt.findFirst({
    where: { userId: user.id, quizId: quiz.id, status: "IN_PROGRESS" },
    orderBy: { startedAt: "desc" },
  });

  if (activeAttempt) {
    const deadlineMs =
      activeAttempt.startedAt.getTime() +
      quiz.durationMinutes * 60 * 1000 +
      GRACE_PERIOD_MS;

    if (now.getTime() <= deadlineMs) {
      const remainingSeconds = Math.max(
        0,
        Math.floor(
          (activeAttempt.startedAt.getTime() +
            quiz.durationMinutes * 60 * 1000 -
            now.getTime()) /
            1000
        )
      );
      let answers: Record<string, AnyAnswerPayload> = {};
      try {
        answers = JSON.parse(activeAttempt.answersJson);
      } catch {
        answers = {};
      }
      return NextResponse.json({
        attemptId: activeAttempt.id,
        startedAt: activeAttempt.startedAt.toISOString(),
        remainingSeconds,
        answers,
        resumed: true,
      });
    }

    // Lượt cũ đã quá hạn → chốt nguyên tử status = SUBMITTED trước để tránh race condition
    let savedAnswers: Record<string, AnyAnswerPayload> = {};
    try {
      savedAnswers = JSON.parse(activeAttempt.answersJson);
    } catch {
      savedAnswers = {};
    }

    const totalQuestions = quiz.questions.length;
    const hasEssay = quiz.questions.some((q) => q.questionType === "ESSAY");
    let correctCount = 0;
    let mcqEarned = 0;
    let totalMax = 0;

    for (const q of quiz.questions) {
      totalMax += q.maxScore;
      if (q.questionType === "MCQ" && savedAnswers[q.id] === q.correctOption) {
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
    const finalSubmittedAt = new Date(deadlineMs);

    const claimed = await prisma.quizAttempt.updateMany({
      where: { id: activeAttempt.id, status: "IN_PROGRESS" },
      data: {
        status: "SUBMITTED",
        gradingStatus,
        submittedAt: finalSubmittedAt,
        score,
        correctCount,
        totalQuestions,
        durationSeconds: quiz.durationMinutes * 60,
      },
    });

    if (claimed.count === 1) {
      const submissionPdfUrl = await generateAndUploadSubmissionPdf({
        quizTitle: quiz.title,
        quizTargetGrade: quiz.targetGrade,
        studentName: user.fullName,
        studentUsername: user.username,
        classGroup: user.classGroup,
        submittedAt: finalSubmittedAt,
        questions: quiz.questions,
        answers: savedAnswers,
      });

      if (submissionPdfUrl) {
        await prisma.quizAttempt.update({
          where: { id: activeAttempt.id },
          data: {
            submissionPdfUrl,
            answersJson: JSON.stringify(stripHeavyMediaFromAnswers(savedAnswers)),
          },
        });
      }
    }
  }

  const submittedCount = await prisma.quizAttempt.count({
    where: { userId: user.id, quizId: quiz.id, status: "SUBMITTED" },
  });

  if (user.role !== "TEACHER" && submittedCount >= quiz.maxAttempts) {
    return NextResponse.json(
      { error: `Bạn đã dùng hết ${quiz.maxAttempts} lượt làm bài cho đề này.` },
      { status: 403 }
    );
  }

  const newAttempt = await prisma.quizAttempt.create({
    data: {
      userId: user.id,
      quizId: quiz.id,
      status: "IN_PROGRESS",
      answersJson: "{}",
      totalQuestions: quiz.questions.length,
      startedAt: now,
    },
  });

  return NextResponse.json({
    attemptId: newAttempt.id,
    startedAt: newAttempt.startedAt.toISOString(),
    remainingSeconds: quiz.durationMinutes * 60,
    answers: {},
    resumed: false,
  });
}
