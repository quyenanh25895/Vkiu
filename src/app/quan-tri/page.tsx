import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDateTimeVN } from "@/lib/utils";
import { BookOpen, ClipboardCheck, MessageSquare, Users } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [
    studentCount,
    courseCount,
    quizCount,
    newConsultations,
    recentSubmissions,
    recentConsultations,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.course.count(),
    prisma.quiz.count(),
    prisma.consultationRequest.count({ where: { status: "NEW" } }),
    prisma.quizAttempt.findMany({
      where: { status: "SUBMITTED" },
      include: { user: true, quiz: true },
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
      color: "bg-[#2F5D50]/10 text-[#2F5D50]",
    },
    {
      label: "Chuyên đề",
      value: courseCount,
      href: "/quan-tri/chuyen-de",
      icon: BookOpen,
      color: "bg-[#9B3B2E]/10 text-[#9B3B2E]",
    },
    {
      label: "Đề luyện tập",
      value: quizCount,
      href: "/quan-tri/de-thi",
      icon: ClipboardCheck,
      color: "bg-amber-100 text-amber-800",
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs hover:border-[#9B3B2E]/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#6B635B]">{item.label}</span>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.color}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="font-literary mt-3 text-3xl font-bold text-[#1F2421]">
                {item.value}
              </p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#EFE8DD] pb-3">
            <h2 className="font-literary text-lg font-bold text-[#1F2421]">
              Bài tập nộp gần đây
            </h2>
            <Link href="/quan-tri/thong-ke" className="text-xs font-semibold text-[#9B3B2E] hover:underline">
              Xem bảng điểm →
            </Link>
          </div>
          {recentSubmissions.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6B635B]">Chưa có học sinh nộp bài.</p>
          ) : (
            <ul className="divide-y divide-[#F0E9DE]">
              {recentSubmissions.map((sub) => (
                <li key={sub.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1F2421] truncate">{sub.user.fullName}</p>
                    <p className="text-xs text-[#6B635B] truncate">{sub.quiz.title}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-block rounded-lg bg-[#EDF5F2] px-2.5 py-1 text-xs font-bold text-[#2F5D50]">
                      {sub.score.toFixed(1)} đ ({sub.correctCount}/{sub.totalQuestions})
                    </span>
                    <p className="mt-0.5 text-[11px] text-[#8C837A]">
                      {formatDateTimeVN(sub.submittedAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#EFE8DD] pb-3">
            <h2 className="font-literary text-lg font-bold text-[#1F2421]">
              Đăng ký tư vấn mới
            </h2>
            <Link href="/quan-tri/tu-van" className="text-xs font-semibold text-[#9B3B2E] hover:underline">
              Quản lý tất cả →
            </Link>
          </div>
          {recentConsultations.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6B635B]">Chưa có yêu cầu tư vấn nào.</p>
          ) : (
            <ul className="divide-y divide-[#F0E9DE]">
              {recentConsultations.map((req) => (
                <li key={req.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#1F2421]">{req.name}</p>
                    <span className="rounded-full bg-[#F3ECE1] px-2.5 py-0.5 text-xs font-medium text-[#9B3B2E]">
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
