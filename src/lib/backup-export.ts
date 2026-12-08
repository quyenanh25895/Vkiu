import type { PrismaClient } from "@prisma/client";

/**
 * Xây dựng bản sao lưu đầy đủ 11 nhóm dữ liệu của QuizzNV.
 * Tuyệt đối ẩn passwordHash, playerToken và các AppSetting chứa khóa bí mật.
 */
export async function buildFullBackupPayload(db: PrismaClient) {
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
    db.classGroup.findMany({ orderBy: { createdAt: "asc" } }),
    db.user.findMany({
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
    db.course.findMany({
      include: {
        lessons: {
          orderBy: { order: "asc" },
          include: { materials: true },
        },
      },
      orderBy: { order: "asc" },
    }),
    db.material.findMany({
      where: { lessonId: null },
      orderBy: { createdAt: "desc" },
    }),
    db.quiz.findMany({
      include: { questions: { orderBy: { order: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    db.quizAttempt.findMany({
      where: { status: "SUBMITTED" },
      include: {
        user: { select: { fullName: true, username: true } },
        quiz: { select: { title: true } },
      },
      orderBy: { submittedAt: "desc" },
    }),
    db.announcement.findMany({ orderBy: { createdAt: "desc" } }),
    db.consultationRequest.findMany({ orderBy: { createdAt: "desc" } }),
    db.appSetting.findMany({ orderBy: { key: "asc" } }),
    db.gameDeck.findMany({ orderBy: { createdAt: "desc" } }),
    db.gameRoom.findMany({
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

  return {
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
}
