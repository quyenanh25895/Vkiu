import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

const noteSchema = z.object({
  lessonId: z.string().min(1),
  content: z.string().max(10000),
});

export async function POST(req: Request) {
  const user = await getActiveApiUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = noteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }

    const note = await prisma.studentNote.upsert({
      where: {
        userId_lessonId: {
          userId: user.id,
          lessonId: parsed.data.lessonId,
        },
      },
      update: { content: parsed.data.content },
      create: {
        userId: user.id,
        lessonId: parsed.data.lessonId,
        content: parsed.data.content,
      },
    });

    return NextResponse.json({ ok: true, updatedAt: note.updatedAt });
  } catch {
    return NextResponse.json({ error: "Không thể lưu ghi chú" }, { status: 500 });
  }
}
