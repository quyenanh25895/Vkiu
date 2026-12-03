import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { canUserAccessQuiz } from "@/lib/quiz-access";

const GRACE_PERIOD_MS = 15 * 1000;
const MAX_PAYLOAD_CHARS = 4_000_000;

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

const essayAnswerSchema = z.object({
  text: z.string().max(30000).optional(),
  fileUrl: safeHttpUrlSchema,
  imageDataUrl: imageDataUrlSchema.optional(),
  imageDataUrls: z.array(imageDataUrlSchema).max(6).optional(),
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
    const rawText = await req.text();
    if (rawText.length > MAX_PAYLOAD_CHARS) {
      return NextResponse.json(
        { error: "Dung lượng bài làm vượt quá giới hạn lưu tạm (4 MB)." },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawText);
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
      include: {
        quiz: {
          select: {
            durationMinutes: true,
            isPublic: true,
            targetGrade: true,
            classGroupId: true,
            course: {
              select: { isPublic: true, targetGrade: true, classGroupId: true },
            },
          },
        },
      },
    });

    if (!attempt) {
      return NextResponse.json(
        { error: "Phiên làm bài không tồn tại hoặc đã nộp" },
        { status: 404 }
      );
    }

    if (!canUserAccessQuiz(user, attempt.quiz)) {
      return NextResponse.json(
        { error: "Đề luyện tập này không thuộc lớp học của bạn" },
        { status: 403 }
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
