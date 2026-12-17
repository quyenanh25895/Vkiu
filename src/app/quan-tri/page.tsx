import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { formatDateTimeVN, formatScore, getQuizScaleMax } from "@/lib/utils";
import { BookOpen, ClipboardCheck, ClipboardEdit, MessageSquare, Users } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  await requireTeacher();

  const [
    studentCount,
    courseCount,
    quizCount,
    pendingGradingCount,
    pendingAttempts,
    newConsultations,
    recentSubmissions,
    recentConsultations,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.course.count(),
    prisma.quiz.count({ where: { isGameOnly: false } }),
    prisma.quizAttempt.count({
      where: { status: "SUBMITTED", gradingStatus: "PENDING_REVIEW" },
    }),
    prisma.quizAttempt.findMany({
      where: { status: "SUBMITTED", gradingStatus: "PENDING_REVIEW" },
      include: {
        user: { select: { fullName: true, classGroup: { select: { name: true } } } },
        quiz: { select: { title: true } },
      },
      orderBy: { submittedAt: "asc" },
      take: 6,
    }),
    prisma.consultationRequest.count({ where: { status: "NEW" } }),
    prisma.quizAttempt.findMany({
      where: { status: "SUBMITTED" },
      include: {
        user: true,
        quiz: {
          include: { questions: { select: { questionType: true, maxScore: true } } },
        },
      },
      orderBy: { submittedAt: "desc" },
      take: 6,
    }),
    prisma.consultationRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const stats = [
    {
      label: "Học sinh",
      value: studentCount,
      href: "/quan-tri/hoc-sinh",
      icon: Users,
      color: "bg-[#244F44]/10 text-[#244F44]",
    },
    {
      label: "Chuyên đề",
      value: courseCount,
      href: "/quan-tri/chuyen-de",
      icon: BookOpen,
      color: "bg-[#8F2D22]/10 text-[#8F2D22]",
    },
    {
      label: "Bài chờ chấm",
      value: pendingGradingCount,
      href: pendingAttempts[0]
        ? `/quan-tri/cham-bai/${pendingAttempts[0].id}`
        : "/quan-tri/thong-ke",
      icon: ClipboardEdit,
      color: "bg-amber-100 text-amber-900",
    },
    {
      label: "Đề luyện tập",
      value: quizCount,
      href: "/quan-tri/de-thi",
      icon: ClipboardCheck,
      color: "bg-[#F1E9DA] text-[#57534E]",
    },
    {
      label: "Tư vấn mới",
      value: newConsultations,
      href: "/quan-tri/tu-van",
      icon: MessageSquare,
      color: "bg-blue-100 text-blue-800",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
          Bảng điều khiển Giáo viên
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Tổng quan lớp học, bài tập học sinh đã nộp và các yêu cầu tư vấn mới nhất.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="editorial-card editorial-card-hover min-w-0 rounded-2xl p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate whitespace-nowrap text-xs font-medium text-[#57534E] xl:text-[13px]">
                  {item.label}
                </span>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${item.color}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="font-display mt-3 text-3xl font-bold text-[#1C1917]">
                {item.value}
              </p>
            </Link>
          );
        })}
      </div>

      {pendingAttempts.length > 0 && (
        <section className="rounded-2xl border border-amber-300/70 bg-amber-50/70 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-amber-950">
              <ClipboardEdit className="h-5 w-5 text-[#8F2D22]" />
              Hàng đợi bài tự luận chờ chấm ({pendingGradingCount})
            </h2>
            <Link
              href={`/quan-tri/cham-bai/${pendingAttempts[0].id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#8F2D22] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#732219]"
            >
              Chấm bài đầu tiên ngay →
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-amber-200/70">
            {pendingAttempts.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#1C1917]">
                    {item.user.fullName}{" "}
                    {item.user.classGroup?.name && (
                      <span className="font-normal text-xs text-[#57534E]">
                        ({item.user.classGroup.name})
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-[#57534E]">
                    {item.quiz.title} • Nộp lúc {formatDateTimeVN(item.submittedAt)}
                  </p>
                </div>
                <Link
                  href={`/quan-tri/cham-bai/${item.id}`}
                  className="shrink-0 rounded-lg border border-[#8F2D22]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#8F2D22] hover:bg-[#8F2D22] hover:text-white transition-colors"
                >
                  Chấm bài
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DD] pb-3">
            <h2 className="font-literary text-lg font-bold text-[#1F2421]">
              Bài tập nộp gần đây
            </h2>
            <Link href="/quan-tri/thong-ke" className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#9B3B2E] hover:underline">
              Xem bảng điểm →
            </Link>
          </div>
          {recentSubmissions.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6B635B]">Chưa có học sinh nộp bài.</p>
          ) : (
            <ul className="divide-y divide-[#F0E9DE]">
              {recentSubmissions.map((sub) => (
                <li key={sub.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#1F2421]">{sub.user.fullName}</p>
                    <p className="truncate text-xs text-[#6B635B]">{sub.quiz.title}</p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-2 sm:block sm:text-right">
                    {sub.gradingStatus === "PENDING_REVIEW" ? (
                      <Link
                        href={`/quan-tri/cham-bai/${sub.id}`}
                        className="inline-block rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-200"
                      >
                        Chờ chấm tự luận →
                      </Link>
                    ) : (
                      <Link
                        href={`/quan-tri/cham-bai/${sub.id}`}
                        className="inline-block rounded-lg bg-[#EAF2EF] px-2.5 py-1 text-xs font-bold text-[#244F44] hover:underline"
                      >
                        {formatScore(sub.score)}/{getQuizScaleMax(sub.quiz.questions)} đ
                        {sub.gradingStatus === "AUTO_GRADED"
                          ? ` (${sub.correctCount}/${sub.totalQuestions})`
                          : ""}
                      </Link>
                    )}
                    <p className="mt-0.5 text-[11px] text-[#8C837A]">
                      {formatDateTimeVN(sub.submittedAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DD] pb-3">
            <h2 className="font-literary text-lg font-bold text-[#1F2421]">
              Đăng ký tư vấn mới
            </h2>
            <Link href="/quan-tri/tu-van" className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#9B3B2E] hover:underline">
              Quản lý tất cả →
            </Link>
          </div>
          {recentConsultations.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6B635B]">Chưa có yêu cầu tư vấn nào.</p>
          ) : (
            <ul className="divide-y divide-[#F0E9DE]">
              {recentConsultations.map((req) => (
                <li key={req.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words font-semibold text-[#1F2421]">{req.name}</p>
                    <span className="shrink-0 rounded-full bg-[#F3ECE1] px-2.5 py-0.5 text-xs font-medium text-[#9B3B2E]">
                      {req.phone}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#6B635B]">
                    {req.grade} {req.note ? `• ${req.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
