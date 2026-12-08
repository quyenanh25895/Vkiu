import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-guard";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MaterialCard } from "@/components/MaterialCard";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { formatDateTimeVN, formatScore, getQuizScaleMax } from "@/lib/utils";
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
          ? { isGameOnly: false }
          : {
              isGameOnly: false,
              AND: [
                targetClassFilter,
                {
                  OR: [{ courseId: null }, { course: courseWhere }],
                },
              ],
            },
      include: {
        course: true,
        questions: { select: { questionType: true, maxScore: true } },
        _count: { select: { questions: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.quizAttempt.findMany({
      where: { userId: user.id, status: "SUBMITTED" },
      include: {
        quiz: {
          include: { questions: { select: { questionType: true, maxScore: true } } },
        },
      },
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

        <section className="bookplate-frame rounded-3xl p-5 sm:p-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#244F44]/20 bg-[#EAF2EF] px-3.5 py-1 text-xs font-semibold tracking-wide text-[#244F44]">
                {user.classGroup
                  ? user.classGroup.name
                  : user.role === "TEACHER"
                  ? "Chế độ xem Giáo viên"
                  : "Học sinh lớp Ngữ văn"}
              </span>
              <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-4xl">
                Xin chào, {user.fullName}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                {user.classGroup?.schedule
                  ? `Lịch học lớp của bạn: ${user.classGroup.schedule}`
                  : "Chúc bạn có một buổi học và ôn luyện thật hiệu quả!"}
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[#E5DCCB] overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#F7F1E5] text-center">
              <div className="min-w-0 px-2 py-3 sm:px-5 sm:py-3.5">
                <p className="font-display text-xl font-bold text-[#8F2D22] sm:text-2xl">{courses.length}</p>
                <p className="mt-0.5 text-[11px] font-medium leading-tight text-[#57534E]">Chuyên đề</p>
              </div>
              <div className="min-w-0 px-2 py-3 sm:px-5 sm:py-3.5">
                <p className="font-display text-xl font-bold text-[#9A5B13] sm:text-2xl">
                  {pendingQuizzes.length}
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-tight text-[#57534E]">Bài chưa làm</p>
              </div>
              <div className="min-w-0 px-2 py-3 sm:px-5 sm:py-3.5">
                <p className="font-display text-xl font-bold text-[#244F44] sm:text-2xl">
                  {myAttempts.length}
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-tight text-[#57534E]">Lượt đã nộp</p>
              </div>
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-display flex items-center gap-2.5 text-xl font-bold text-[#1C1917] sm:text-2xl">
            <ClipboardCheck className="h-5 w-5 shrink-0 text-[#8F2D22]" aria-hidden="true" />
            Bài tập trắc nghiệm & Tự luận trực tuyến
          </h2>

          {quizzes.length === 0 ? (
            <p className="editorial-card mt-3 rounded-2xl p-6 text-sm text-[#57534E]">
              Hiện chưa có bài tập nào được giao.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {quizzes.map((quiz) => {
                const attempts = attemptsByQuiz.get(quiz.id) ?? [];
                const gradedAttempts = attempts.filter(
                  (a) => a.gradingStatus !== "PENDING_REVIEW"
                );
                const bestScore =
                  gradedAttempts.length > 0
                    ? Math.max(...gradedAttempts.map((a) => a.score))
                    : null;
                const hasPendingOnly =
                  attempts.length > 0 && gradedAttempts.length === 0;
                const scaleMax = getQuizScaleMax(quiz.questions);

                return (
                  <article
                    key={quiz.id}
                    className="editorial-card editorial-card-hover flex min-w-0 flex-col justify-between rounded-2xl p-5 sm:p-6"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold tracking-wide text-[#244F44]">
                          {quiz.course?.title ?? "Bài luyện tập chung"}
                        </span>
                        {bestScore !== null ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#244F44]/20 bg-[#EAF2EF] px-2.5 py-0.5 text-xs font-bold text-[#244F44]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Cao nhất: {formatScore(bestScore)}/{scaleMax}đ
                          </span>
                        ) : hasPendingOnly ? (
                          <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            Đã nộp — Chờ cô chấm
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            Chưa làm
                          </span>
                        )}
                      </div>
                      <h3 className="font-display mt-2.5 text-xl font-bold leading-snug text-[#1C1917]">
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">{quiz.description}</p>
                      )}
                      <div className="mt-3.5 flex flex-wrap gap-2 text-xs text-[#57534E]">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-1">
                          <Clock className="h-3.5 w-3.5 text-[#8F2D22]" aria-hidden="true" /> {quiz.durationMinutes} phút
                        </span>
                        <span className="rounded-lg border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-1">
                          {quiz._count.questions} câu hỏi
                        </span>
                        <span className="rounded-lg border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-1">
                          Đã làm {attempts.length}/{quiz.maxAttempts} lần
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/lop-hoc/bai-tap/${quiz.id}`}
                      className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#8F2D22] px-4 py-2.5 text-sm font-semibold text-[#FFFDF9] shadow-xs transition-colors hover:bg-[#732219]"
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
          <h2 className="font-display flex items-center gap-2.5 text-xl font-bold text-[#1C1917] sm:text-2xl">
            <BookOpen className="h-5 w-5 shrink-0 text-[#244F44]" aria-hidden="true" />
            Chuyên đề & Bài giảng được mở
          </h2>

          <div className="mt-4 space-y-5">
            {courses.map((course) => (
              <div
                key={course.id}
                className="editorial-card rounded-2xl p-5 sm:p-6"
              >
                <h3 className="font-display text-xl font-bold text-[#1C1917]">
                  {course.title}
                </h3>
                {course.description && (
                  <p className="mt-1 text-sm leading-relaxed text-[#57534E]">{course.description}</p>
                )}

                <div className="mt-4 divide-y divide-[#EBE3D4] overflow-hidden rounded-xl border border-[#E5DCCB] bg-[#F7F1E5]">
                  {course.lessons.length === 0 ? (
                    <p className="p-4 text-xs italic text-[#78716C]">
                      Chuyên đề này đang được cô cập nhật bài giảng.
                    </p>
                  ) : (
                    course.lessons.map((lesson) => (
                      <Link
                        key={lesson.id}
                        href={`/lop-hoc/bai-giang/${lesson.id}`}
                        className="flex min-h-[56px] flex-col gap-2.5 p-3.5 transition-colors hover:bg-[#EFE6D5] sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="flex min-w-0 items-start gap-3 sm:items-center">
                          <PlayCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#8F2D22] sm:mt-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-[#1C1917]">
                              {lesson.title}
                            </p>
                            <p className="text-xs text-[#57534E]">
                              Video bài giảng & Tóm tắt lý thuyết
                              {lesson._count.materials > 0 &&
                                ` • ${lesson._count.materials} tài liệu đính kèm`}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-[#D3C5AE] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#244F44] sm:self-auto">
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Học ngay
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
            <h2 className="font-display flex items-center gap-2.5 text-xl font-bold text-[#1C1917] sm:text-2xl">
              <FolderLock className="h-5 w-5 shrink-0 text-[#8F2D22]" aria-hidden="true" />
              Kho tài liệu nội bộ của lớp ({internalMaterials.length})
            </h2>
            <span className="text-xs font-medium text-[#57534E]">
              Chỉ hiển thị cho học sinh đã đăng nhập
            </span>
          </div>

          {internalMaterials.length === 0 ? (
            <p className="editorial-card mt-3 rounded-2xl p-6 text-sm text-[#57534E]">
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
          <section className="editorial-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2.5 text-xl font-bold text-[#1C1917]">
              <Award className="h-5 w-5 text-[#B8925A]" aria-hidden="true" />
              Lịch sử điểm số của bạn
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5DCCB] text-xs uppercase tracking-wider text-[#57534E]">
                    <th className="py-2.5 pr-4">Bài tập</th>
                    <th className="py-2.5 pr-4">Điểm</th>
                    <th className="py-2.5 pr-4">Thời điểm nộp</th>
                    <th className="py-2.5">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE7D8]">
                  {myAttempts.slice(0, 10).map((sub) => (
                    <tr key={sub.id} className="hover:bg-[#FAF6EE]">
                      <td className="py-3 pr-4 font-medium text-[#1C1917]">
                        <Link
                          href={`/lop-hoc/bai-tap/${sub.quizId}`}
                          className="hover:text-[#8F2D22] hover:underline"
                        >
                          {sub.quiz.title}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">
                        {sub.gradingStatus === "PENDING_REVIEW" ? (
                          <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            Chờ cô chấm
                          </span>
                        ) : (
                          <span className="rounded-lg border border-[#244F44]/20 bg-[#EAF2EF] px-2.5 py-1 text-xs font-bold text-[#244F44]">
                            {formatScore(sub.score)} / {getQuizScaleMax(sub.quiz.questions)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#57534E]">
                        {formatDateTimeVN(sub.submittedAt)}
                      </td>
                      <td className="py-3">
                        <Link
                          href={`/lop-hoc/bai-lam/${sub.id}`}
                          className="text-xs font-semibold text-[#8F2D22] hover:underline"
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
        <section className="editorial-card rounded-2xl p-5 sm:p-6">
          <details>
            <summary className="flex min-h-[36px] cursor-pointer list-none items-center gap-2 text-sm font-bold text-[#1C1917]">
              <KeyRound className="h-4 w-4 text-[#244F44]" aria-hidden="true" />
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
