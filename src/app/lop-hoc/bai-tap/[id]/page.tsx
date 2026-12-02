import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-guard";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { QuizRunner, type AnswerValue } from "@/components/QuizRunner";
import { formatDateTimeVN, formatDuration } from "@/lib/utils";
import { ArrowLeft, History, MessageSquareQuote } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function QuizTakePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireAuth();
  const { id } = await params;

  // Tuyệt đối KHÔNG select correctOption và explanationMarkdown khi gửi xuống Client
  const [quiz, mySubmittedAttempts, inProgressAttempt] = await Promise.all([
    prisma.quiz.findUnique({
      where: { id },
      include: {
        course: true,
        questions: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            order: true,
            sectionTitle: true,
            sectionPassage: true,
            questionType: true,
            maxScore: true,
            contentMarkdown: true,
            imageUrl: true,
            optionA: true,
            optionB: true,
            optionC: true,
            optionD: true,
          },
        },
      },
    }),
    prisma.quizAttempt.findMany({
      where: { userId: user.id, quizId: id, status: "SUBMITTED" },
      orderBy: { submittedAt: "desc" },
    }),
    prisma.quizAttempt.findFirst({
      where: { userId: user.id, quizId: id, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
    }),
  ]);

  if (!quiz) notFound();

  const now = new Date();
  let activeAttemptInit: {
    attemptId: string;
    remainingSeconds: number;
    answers: Record<string, AnswerValue>;
  } | null = null;

  if (inProgressAttempt) {
    const remaining = Math.floor(
      (inProgressAttempt.startedAt.getTime() +
        quiz.durationMinutes * 60 * 1000 -
        now.getTime()) /
        1000
    );
    if (remaining > 0) {
      let parsedAnswers: Record<string, AnswerValue> = {};
      try {
        parsedAnswers = JSON.parse(inProgressAttempt.answersJson);
      } catch {
        parsedAnswers = {};
      }
      activeAttemptInit = {
        attemptId: inProgressAttempt.id,
        remainingSeconds: remaining,
        answers: parsedAnswers,
      };
    }
  }

  let canAttempt = true;
  let blockReason: string | null = null;

  if (quiz.openAt && now < quiz.openAt) {
    canAttempt = false;
    blockReason = `Đề này sẽ mở vào lúc ${formatDateTimeVN(quiz.openAt)}.`;
  } else if (quiz.closeAt && now > quiz.closeAt) {
    canAttempt = false;
    blockReason = `Đề này đã đóng lúc ${formatDateTimeVN(quiz.closeAt)}.`;
  } else if (
    user.role !== "TEACHER" &&
    !activeAttemptInit &&
    mySubmittedAttempts.length >= quiz.maxAttempts
  ) {
    canAttempt = false;
    blockReason = `Bạn đã hoàn thành tối đa ${quiz.maxAttempts} lượt làm bài cho đề này.`;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div>
          <Link
            href="/lop-hoc"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B3B2E] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Lớp học
          </Link>
          <h1 className="font-literary mt-2 text-2xl font-bold text-[#1F2421]">
            {quiz.title}
          </h1>
          {quiz.description && (
            <p className="mt-1 text-sm text-[#544C44]">{quiz.description}</p>
          )}
        </div>

        <QuizRunner
          quizId={quiz.id}
          userId={user.id}
          durationMinutes={quiz.durationMinutes}
          passageMarkdown={quiz.passageMarkdown}
          questions={quiz.questions}
          canAttempt={canAttempt}
          blockReason={blockReason}
          activeAttempt={activeAttemptInit}
        />

        {mySubmittedAttempts.length > 0 && (
          <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
            <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#1F2421]">
              <History className="h-4 w-4 text-[#2F5D50]" />
              Các lần làm bài trước đây ({mySubmittedAttempts.length}/{quiz.maxAttempts})
            </h2>
            <ul className="mt-3 divide-y divide-[#F0E9DE] text-sm">
              {mySubmittedAttempts.map((sub, idx) => (
                <li key={sub.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#1F2421]">
                        Lần {mySubmittedAttempts.length - idx}
                      </span>
                      <span className="ml-2 text-xs text-[#6B635B]">
                        ({formatDateTimeVN(sub.submittedAt)} • {formatDuration(sub.durationSeconds)})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {sub.gradingStatus === "PENDING_REVIEW" ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          Chờ cô chấm tự luận
                        </span>
                      ) : (
                        <span className="rounded-lg bg-[#EDF5F2] px-2.5 py-1 text-xs font-bold text-[#2F5D50]">
                          {sub.score.toFixed(1)} điểm
                        </span>
                      )}
                      <Link
                        href={`/lop-hoc/bai-lam/${sub.id}`}
                        className="rounded-lg border border-[#D8CEC0] bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold text-[#9B3B2E] hover:bg-[#F3ECE1]"
                      >
                        Xem chi tiết →
                      </Link>
                    </div>
                  </div>
                  {sub.teacherFeedback && (
                    <div className="mt-2 flex items-start gap-2 rounded-xl bg-[#FAF7F2] p-3 text-xs text-[#3A332C] border border-[#EFE8DD]">
                      <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-[#9B3B2E]" />
                      <div>
                        <span className="font-bold text-[#9B3B2E]">Nhận xét của cô:</span>{" "}
                        {sub.teacherFeedback}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
