import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

export async function GET() {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  const [classGroups, students, courses, quizzes, attempts] = await Promise.all([
    prisma.classGroup.findMany(),
    prisma.user.findMany({
      where: { role: "STUDENT" },
      select: {
        id: true,
        fullName: true,
        username: true,
        email: true,
        isActive: true,
        classGroupId: true,
        createdAt: true,
      },
    }),
    prisma.course.findMany({ include: { lessons: { include: { materials: true } } } }),
    prisma.quiz.findMany({ include: { questions: true } }),
    prisma.quizAttempt.findMany({
      where: { status: "SUBMITTED" },
      include: {
        user: { select: { fullName: true, username: true } },
        quiz: { select: { title: true } },
      },
    }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    classGroups,
    students,
    courses,
    quizzes,
    attempts,
  };

  const dateTag = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="sao-luu-lop-ngu-van-${dateTag}.json"`,
    },
  });
}
