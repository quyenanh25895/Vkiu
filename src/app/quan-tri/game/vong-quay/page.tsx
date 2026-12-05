import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { filterPlayableMcqQuestions } from "@/lib/game";
import { AdminGameTabs } from "@/components/AdminGameTabs";
import { ClassWheelSpinner } from "@/components/ClassWheelSpinner";

export const dynamic = "force-dynamic";

export default async function AdminWheelGamePage() {
  await requireTeacher();

  const [classGroups, quizzes, roomCount, deckCount] = await Promise.all([
    prisma.classGroup.findMany({
      orderBy: [{ gradeLevel: "desc" }, { classCode: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        users: {
          where: { role: "STUDENT", isActive: true },
          orderBy: { fullName: "asc" },
          select: { id: true, fullName: true },
        },
      },
    }),
    prisma.quiz.findMany({
      where: { questions: { some: { questionType: "MCQ" } } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        title: true,
        questions: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            questionType: true,
            contentMarkdown: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
            correctOption: true,
            explanationMarkdown: true,
          },
        },
      },
    }),
    prisma.gameRoom.count(),
    prisma.gameDeck.count(),
  ]);

  const wheelClasses = classGroups
    .filter((c) => c.users.length > 0)
    .map((c) => ({
      id: c.id,
      name: c.name,
      students: c.users,
    }));

  const wheelQuizzes = quizzes
    .map((q) => ({
      id: q.id,
      title: q.title,
      questions: filterPlayableMcqQuestions(q.questions).map((item) => ({
        id: item.id,
        contentMarkdown: item.contentMarkdown,
        optionA: item.optionA,
        optionB: item.optionB,
        optionC: item.optionC,
        optionD: item.optionD,
        correctOption: item.correctOption,
        explanationMarkdown: item.explanationMarkdown,
      })),
    }))
    .filter((q) => q.questions.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8F2D22]">
          Trình chiếu trực tiếp trên lớp
        </p>
        <h1 className="font-display mt-1 text-2xl font-bold text-[#1C1917] sm:text-3xl">
          Đấu trường &amp; Trò chơi Ngữ văn
        </h1>
        <p className="mt-1 text-sm text-[#57534E]">
          Quay chọn ngẫu nhiên học sinh trong lớp và bốc câu hỏi thử thách chiếu trực tiếp lên bảng — không cần học sinh dùng điện thoại.
        </p>
      </div>

      <AdminGameTabs
        activeTab="wheel"
        roomCount={roomCount}
        deckCount={deckCount}
      />

      <ClassWheelSpinner classes={wheelClasses} quizzes={wheelQuizzes} />
    </div>
  );
}
