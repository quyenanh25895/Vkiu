import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json(
      { error: "Không có quyền truy cập" },
      { status: 403 }
    );
  }

  try {
    const [
      classGroups,
      students,
      courses,
      standaloneMaterials,
      quizzes,
      attempts,
      announcements,
      consultationRequests,
      rawAppSettings,
      gameDecks,
      gameRooms,
    ] = await Promise.all([
    prisma.classGroup.findMany({ orderBy: { createdAt: "asc" } }),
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
        updatedAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.course.findMany({
      include: {
        lessons: {
          orderBy: { order: "asc" },
          include: { materials: true },
        },
      },
      orderBy: { order: "asc" },
    }),
    prisma.material.findMany({
      where: { lessonId: null },
      orderBy: { createdAt: "desc" },
    }),
    prisma.quiz.findMany({
      include: { questions: { orderBy: { order: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.quizAttempt.findMany({
      where: { status: "SUBMITTED" },
      include: {
        user: { select: { fullName: true, username: true } },
        quiz: { select: { title: true } },
      },
      orderBy: { submittedAt: "desc" },
    }),
    prisma.announcement.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.consultationRequest.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.appSetting.findMany({ orderBy: { key: "asc" } }),
    prisma.gameDeck.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.gameRoom.findMany({
      include: {
        participants: {
          // Không xuất playerToken bí mật vào file sao lưu
          select: {
            id: true,
            userId: true,
            nickname: true,
            avatar: true,
            teamName: true,
            score: true,
            streak: true,
            bestStreak: true,
            correctCount: true,
            durationMs: true,
            currentIndex: true,
            finishedAt: true,
            createdAt: true,
          },
          orderBy: { score: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

    // Phòng ngừa chiều sâu: không xuất các key cấu hình nếu tên mang tính bí mật
    const appSettings = rawAppSettings.filter(
      (s) => !/(SECRET|TOKEN|API_KEY|PASSWORD)/i.test(s.key)
    );

    const payload = {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      counts: {
        classGroups: classGroups.length,
        students: students.length,
        courses: courses.length,
        standaloneMaterials: standaloneMaterials.length,
        quizzes: quizzes.length,
        attempts: attempts.length,
        announcements: announcements.length,
        consultationRequests: consultationRequests.length,
        appSettings: appSettings.length,
        gameDecks: gameDecks.length,
        gameRooms: gameRooms.length,
      },
      classGroups,
      students,
      courses,
      standaloneMaterials,
      quizzes,
      attempts,
      announcements,
      consultationRequests,
      appSettings,
      gameDecks,
      gameRooms,
    };

    const dateTag = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="sao-luu-lop-ngu-van-${dateTag}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[Admin Backup] error:", err);
    return NextResponse.json(
      { error: "Không thể tạo file sao lưu lúc này. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}
