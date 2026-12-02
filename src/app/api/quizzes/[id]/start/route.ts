import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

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
    include: { questions: true },
  });

  if (!quiz) {
    return NextResponse.json({ error: "Không tìm thấy đề luyện tập" }, { status: 404 });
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
      let answers: Record<string, "A" | "B" | "C" | "D"> = {};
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

    // Lượt cũ đã quá hạn → tự động chốt điểm trên đáp án đã lưu
    let savedAnswers: Record<string, string> = {};
    try {
      savedAnswers = JSON.parse(activeAttempt.answersJson);
    } catch {
      savedAnswers = {};
    }
    const totalQuestions = quiz.questions.length;
    let correctCount = 0;
    for (const q of quiz.questions) {
      if (savedAnswers[q.id] === q.correctOption) correctCount += 1;
    }
    const score =
      totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) / 10 : 0;

    await prisma.quizAttempt.update({
      where: { id: activeAttempt.id },
      data: {
        status: "SUBMITTED",
        submittedAt: new Date(deadlineMs),
        score,
        correctCount,
        totalQuestions,
        durationSeconds: quiz.durationMinutes * 60,
      },
    });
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
