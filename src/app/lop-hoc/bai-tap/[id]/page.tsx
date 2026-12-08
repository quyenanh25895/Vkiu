import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-guard";
import { canUserAccessQuiz, getQuizShuffleSettings } from "@/lib/quiz-access";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { QuizRunner, type AnswerValue } from "@/components/QuizRunner";
import { formatDateTimeVN, formatDuration, formatScore, getQuizScaleMax } from "@/lib/utils";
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
  const [quiz, mySubmittedAttempts, inProgressAttempt, shuffleSettings] = await Promise.all([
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
    getQuizShuffleSettings(id),
  ]);

  if (!quiz) notFound();

  // Chặn học sinh lớp/khối khác mở đề qua đường dẫn trực tiếp
  if (!canUserAccessQuiz(user, quiz)) {
    redirect("/lop-hoc?denied=1");
  }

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

  const scaleMax = getQuizScaleMax(quiz.questions);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <Link
            href="/lop-hoc"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F2D22] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Quay lại Lớp học
          </Link>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#1C1917] sm:text-4xl">
            {quiz.title}
          </h1>
          {quiz.description && (
            <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">{quiz.description}</p>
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
          shuffleQuestions={shuffleSettings.shuffleQuestions}
          shuffleOptions={shuffleSettings.shuffleOptions}
        />

        {mySubmittedAttempts.length > 0 && (
          <section className="editorial-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[#1C1917]">
              <History className="h-4 w-4 text-[#244F44]" aria-hidden="true" />
              Các lần làm bài trước đây ({mySubmittedAttempts.length}/{quiz.maxAttempts})
            </h2>
            <ul className="mt-3 divide-y divide-[#EFE7D8] text-sm">
              {mySubmittedAttempts.map((sub, idx) => (
                <li key={sub.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#1C1917]">
                        Lần {mySubmittedAttempts.length - idx}
                      </span>
                      <span className="ml-2 text-xs text-[#57534E]">
                        ({formatDateTimeVN(sub.submittedAt)} • {formatDuration(sub.durationSeconds)})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {sub.gradingStatus === "PENDING_REVIEW" ? (
                        <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          Chờ cô chấm tự luận
                        </span>
                      ) : (
                        <span className="rounded-lg border border-[#244F44]/20 bg-[#EAF2EF] px-2.5 py-1 text-xs font-bold text-[#244F44]">
                          {formatScore(sub.score)} / {scaleMax} điểm
                        </span>
                      )}
                      <Link
                        href={`/lop-hoc/bai-lam/${sub.id}`}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-[#D3C5AE] bg-[#F7F1E5] px-3 py-1.5 text-xs font-semibold text-[#8F2D22] transition-colors hover:bg-[#EFE6D5]"
                      >
                        Xem chi tiết →
                      </Link>
                    </div>
                  </div>
                  {sub.teacherFeedback && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#E5DCCB] bg-[#F7F1E5] p-3 text-xs leading-relaxed text-[#292524]">
                      <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-[#8F2D22]" aria-hidden="true" />
                      <div className="min-w-0 flex-1 break-words">
                        <span className="font-bold text-[#8F2D22]">Nhận xét của cô:</span>{" "}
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
