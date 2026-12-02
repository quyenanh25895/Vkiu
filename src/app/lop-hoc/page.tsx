import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-guard";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MaterialCard } from "@/components/MaterialCard";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { formatDateTimeVN } from "@/lib/utils";
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  FolderLock,
  KeyRound,
  PlayCircle,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ClassroomDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await requireAuth();
  const { denied } = await searchParams;

  const studentGrade = user.classGroup?.gradeLevel ?? "";

  const targetClassFilter =
    user.role === "TEACHER"
      ? {}
      : {
          OR: [
            { classGroupId: null, targetGrade: "" },
            ...(studentGrade ? [{ classGroupId: null, targetGrade: studentGrade }] : []),
            ...(user.classGroupId ? [{ classGroupId: user.classGroupId }] : []),
          ],
        };

  const courseWhere =
    user.role === "TEACHER"
      ? {}
      : {
          OR: [
            ...(targetClassFilter.OR ?? []),
            { isPublic: true },
          ],
        };

  const [courses, quizzes, myAttempts, internalMaterials] = await Promise.all([
    prisma.course.findMany({
      where: courseWhere,
      include: {
        lessons: {
          include: { _count: { select: { materials: true } } },
          orderBy: { order: "asc" },
        },
      },
      orderBy: { order: "asc" },
    }),
    prisma.quiz.findMany({
      where:
        user.role === "TEACHER"
          ? {}
          : {
              AND: [
                targetClassFilter,
                {
                  OR: [{ courseId: null }, { course: courseWhere }],
                },
              ],
            },
      include: {
        course: true,
        _count: { select: { questions: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.quizAttempt.findMany({
      where: { userId: user.id, status: "SUBMITTED" },
      include: { quiz: true },
      orderBy: { submittedAt: "desc" },
    }),
    prisma.material.findMany({
      where: {
        isPublic: false,
        ...(user.role === "TEACHER"
          ? {}
          : {
              AND: [
                targetClassFilter,
                {
                  OR: [{ lessonId: null }, { lesson: { course: courseWhere } }],
                },
              ],
            }),
      },
      include: { lesson: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const attemptsByQuiz = new Map<string, typeof myAttempts>();
  for (const sub of myAttempts) {
    const arr = attemptsByQuiz.get(sub.quizId) ?? [];
    arr.push(sub);
    attemptsByQuiz.set(sub.quizId, arr);
  }

  const pendingQuizzes = quizzes.filter((q) => !attemptsByQuiz.has(q.id));

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 sm:px-6">
        {denied === "1" && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Khu vực Quản trị chỉ dành cho tài khoản Giáo viên. Bạn đã được chuyển về trang Lớp học.
            </span>
          </div>
        )}

        <section className="rounded-3xl border border-[#E8E1D5] bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5F2] px-3 py-1 text-xs font-semibold text-[#2F5D50]">
                {user.classGroup
                  ? user.classGroup.name
                  : user.role === "TEACHER"
                  ? "Chế độ xem Giáo viên"
                  : "Học sinh lớp Ngữ văn"}
              </span>
              <h1 className="font-literary mt-3 text-2xl font-bold text-[#1F2421] sm:text-3xl">
                Xin chào, {user.fullName}
              </h1>
              <p className="mt-1 text-sm text-[#6B635B]">
                {user.classGroup?.schedule
                  ? `Lịch học lớp của bạn: ${user.classGroup.schedule}`
                  : "Chúc bạn có một buổi học và ôn luyện thật hiệu quả!"}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl bg-[#FAF7F2] px-4 py-3 border border-[#EFE8DD]">
                <p className="font-literary text-xl font-bold text-[#9B3B2E]">{courses.length}</p>
                <p className="text-[11px] text-[#6B635B]">Chuyên đề</p>
              </div>
              <div className="rounded-2xl bg-[#FAF7F2] px-4 py-3 border border-[#EFE8DD]">
                <p className="font-literary text-xl font-bold text-amber-700">
                  {pendingQuizzes.length}
                </p>
                <p className="text-[11px] text-[#6B635B]">Bài chưa làm</p>
              </div>
              <div className="rounded-2xl bg-[#FAF7F2] px-4 py-3 border border-[#EFE8DD]">
                <p className="font-literary text-xl font-bold text-[#2F5D50]">
                  {myAttempts.length}
                </p>
                <p className="text-[11px] text-[#6B635B]">Lượt đã nộp</p>
              </div>
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-literary flex items-center gap-2 text-xl font-bold text-[#1F2421]">
            <ClipboardCheck className="h-5 w-5 text-[#9B3B2E]" />
            Bài tập trắc nghiệm trực tuyến
          </h2>

          {quizzes.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-[#E8E1D5] bg-white p-6 text-sm text-[#6B635B]">
              Hiện chưa có bài tập trắc nghiệm nào được giao.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {quizzes.map((quiz) => {
                const attempts = attemptsByQuiz.get(quiz.id) ?? [];
                const bestScore =
                  attempts.length > 0 ? Math.max(...attempts.map((a) => a.score)) : null;

                return (
                  <article
                    key={quiz.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#2F5D50]">
                          {quiz.course?.title ?? "Bài luyện tập chung"}
                        </span>
                        {bestScore !== null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF5F2] px-2.5 py-0.5 text-xs font-bold text-[#2F5D50]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Cao nhất: {bestScore.toFixed(1)}đ
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Chưa làm
                          </span>
                        )}
                      </div>
                      <h3 className="font-literary mt-2 text-lg font-bold text-[#1F2421]">
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p className="mt-1 text-sm text-[#544C44]">{quiz.description}</p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#6B635B]">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECE1] px-2.5 py-1">
                          <Clock className="h-3.5 w-3.5" /> {quiz.durationMinutes} phút
                        </span>
                        <span className="rounded-lg bg-[#F3ECE1] px-2.5 py-1">
                          {quiz._count.questions} câu hỏi
                        </span>
                        <span className="rounded-lg bg-[#F3ECE1] px-2.5 py-1">
                          Đã làm {attempts.length}/{quiz.maxAttempts} lần
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/lop-hoc/bai-tap/${quiz.id}`}
                      className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#9B3B2E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23] transition-colors"
                    >
                      {attempts.length > 0 ? "Vào xem lại / Làm lại" : "Bắt đầu làm bài"}
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-literary flex items-center gap-2 text-xl font-bold text-[#1F2421]">
            <BookOpen className="h-5 w-5 text-[#2F5D50]" />
            Chuyên đề & Bài giảng được mở
          </h2>

          <div className="mt-4 space-y-5">
            {courses.map((course) => (
              <div
                key={course.id}
                className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
              >
                <h3 className="font-literary text-lg font-bold text-[#1F2421]">
                  {course.title}
                </h3>
                {course.description && (
                  <p className="mt-1 text-sm text-[#6B635B]">{course.description}</p>
                )}

                <div className="mt-4 divide-y divide-[#F0E9DE] rounded-xl border border-[#EFE8DD] bg-[#FAF7F2]">
                  {course.lessons.length === 0 ? (
                    <p className="p-4 text-xs italic text-[#8C837A]">
                      Chuyên đề này đang được cô cập nhật bài giảng.
                    </p>
                  ) : (
                    course.lessons.map((lesson) => (
                      <Link
                        key={lesson.id}
                        href={`/lop-hoc/bai-giang/${lesson.id}`}
                        className="flex items-center justify-between gap-3 p-3.5 hover:bg-[#F3ECE1] transition-colors first:rounded-t-xl last:rounded-b-xl"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PlayCircle className="h-5 w-5 shrink-0 text-[#9B3B2E]" />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-[#1F2421] truncate">
                              {lesson.title}
                            </p>
                            <p className="text-xs text-[#6B635B]">
                              Video bài giảng & Tóm tắt lý thuyết
                              {lesson._count.materials > 0 &&
                                ` • ${lesson._count.materials} tài liệu đính kèm`}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#2F5D50] border border-[#E4DBCE]">
                          <FileText className="h-3.5 w-3.5" /> Học ngay
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Kho tài liệu & Giáo án nội bộ dành riêng cho học sinh đã đăng nhập */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-literary flex items-center gap-2 text-xl font-bold text-[#1F2421]">
              <FolderLock className="h-5 w-5 text-[#9B3B2E]" />
              Kho tài liệu nội bộ của lớp ({internalMaterials.length})
            </h2>
            <span className="text-xs text-[#6B635B]">
              Chỉ hiển thị cho học sinh đã đăng nhập
            </span>
          </div>

          {internalMaterials.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-[#E8E1D5] bg-white p-6 text-sm text-[#6B635B]">
              Hiện chưa có tài liệu nội bộ nào được đăng tải cho lớp của bạn.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {internalMaterials.map((mat) => (
                <MaterialCard
                  key={mat.id}
                  title={mat.title}
                  category={mat.category}
                  description={mat.description}
                  driveUrl={mat.driveUrl}
                  driveFileId={mat.driveFileId}
                  lessonTitle={mat.lesson?.title}
                />
              ))}
            </div>
          )}
        </section>

        {myAttempts.length > 0 && (
          <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
            <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
              <Award className="h-5 w-5 text-amber-600" />
              Lịch sử điểm số của bạn
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFE8DD] text-xs uppercase text-[#6B635B]">
                    <th className="py-2 pr-4">Bài tập</th>
                    <th className="py-2 pr-4">Điểm</th>
                    <th className="py-2 pr-4">Thời điểm nộp</th>
                    <th className="py-2">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4EFE6]">
                  {myAttempts.slice(0, 10).map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-2.5 pr-4 font-medium text-[#1F2421]">
                        <Link
                          href={`/lop-hoc/bai-tap/${sub.quizId}`}
                          className="hover:text-[#9B3B2E] hover:underline"
                        >
                          {sub.quiz.title}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-4">
                        {sub.gradingStatus === "PENDING_REVIEW" ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            Chờ cô chấm
                          </span>
                        ) : (
                          <span className="rounded-lg bg-[#EDF5F2] px-2.5 py-1 text-xs font-bold text-[#2F5D50]">
                            {sub.score.toFixed(1)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-[#6B635B]">
                        {formatDateTimeVN(sub.submittedAt)}
                      </td>
                      <td className="py-2.5">
                        <Link
                          href={`/lop-hoc/bai-lam/${sub.id}`}
                          className="text-xs font-semibold text-[#9B3B2E] hover:underline"
                        >
                          Xem bài chấm →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Bảo mật tài khoản: Đổi mật khẩu */}
        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <details>
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-[#1F2421]">
              <KeyRound className="h-4 w-4 text-[#2F5D50]" />
              Đổi mật khẩu tài khoản của bạn
            </summary>
            <div className="mt-4 max-w-lg">
              <ChangePasswordForm />
            </div>
          </details>
        </section>
      </main>

      <Footer />
    </div>
  );
}
