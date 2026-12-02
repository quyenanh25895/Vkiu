import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

const GRACE_PERIOD_MS = 15 * 1000;

const essayAnswerSchema = z.object({
  text: z.string().max(30000).optional(),
  fileUrl: z.string().max(1000).optional(),
  imageDataUrl: z.string().max(900000).optional(), // Ảnh nén < ~650KB base64
  fileName: z.string().max(255).optional(),
});

const answerValueSchema = z.union([
  z.enum(["A", "B", "C", "D"]),
  essayAnswerSchema,
]);

const autosaveSchema = z.object({
  attemptId: z.string().min(1),
  answers: z.record(z.string(), answerValueSchema),
});

export async function PATCH(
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
    const parsed = autosaveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu lưu nháp không hợp lệ" }, { status: 400 });
    }

    const attempt = await prisma.quizAttempt.findFirst({
      where: {
        id: parsed.data.attemptId,
        userId: user.id,
        quizId,
        status: "IN_PROGRESS",
      },
      include: { quiz: { select: { durationMinutes: true } } },
    });

    if (!attempt) {
      return NextResponse.json(
        { error: "Phiên làm bài không tồn tại hoặc đã nộp" },
        { status: 404 }
      );
    }

    const deadlineMs =
      attempt.startedAt.getTime() +
      attempt.quiz.durationMinutes * 60 * 1000 +
      GRACE_PERIOD_MS;

    if (Date.now() > deadlineMs) {
      return NextResponse.json({ error: "Đã hết thời gian làm bài" }, { status: 403 });
    }

    await prisma.quizAttempt.update({
      where: { id: attempt.id },
      data: { answersJson: JSON.stringify(parsed.data.answers) },
    });

    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch {
    return NextResponse.json({ error: "Không thể lưu nháp" }, { status: 500 });
  }
}
