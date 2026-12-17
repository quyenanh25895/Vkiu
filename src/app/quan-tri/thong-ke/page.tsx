import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { BatchAiGradeButton } from "@/components/BatchAiGradeButton";
import { getAttemptAiDraftKey } from "@/lib/ai-grading";
import { canUserAccessQuiz } from "@/lib/quiz-access";
import {
  formatDateTimeVN,
  formatDuration,
  formatScore,
  formatTargetClassLabel,
  getQuizScaleMax,
} from "@/lib/utils";
import { AlertTriangle, CheckCircle2, ClipboardEdit, Download, FileSpreadsheet, XCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ quizId?: string }>;
}) {
  await requireTeacher();
  const { quizId } = await searchParams;

  // Chỉ tải danh sách rút gọn cho thanh tab chọn đề (không tải toàn bộ câu hỏi/bài làm của mọi đề)
  const [quizTabs, students] = await Promise.all([
    prisma.quiz.findMany({
      where: { isGameOnly: false },
      select: {
        id: true,
        title: true,
        _count: { select: { attempts: { where: { status: "SUBMITTED" } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({
      where: { role: "STUDENT", isActive: true },
      select: {
        id: true,
        fullName: true,
        classGroupId: true,
        classGroup: { select: { name: true, gradeLevel: true } },
      },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const targetQuizId =
    quizTabs.find((q) => q.id === quizId)?.id ?? quizTabs[0]?.id ?? null;

  const selectedQuiz = targetQuizId
    ? await prisma.quiz.findUnique({
        where: { id: targetQuizId },
        select: {
          id: true,
          title: true,
          examType: true,
          isPublic: true,
          targetGrade: true,
          classGroupId: true,
          classGroup: { select: { name: true, classCode: true } },
          course: {
            select: { isPublic: true, targetGrade: true, classGroupId: true },
          },
          questions: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              questionType: true,
              maxScore: true,
              contentMarkdown: true,
              correctOption: true,
            },
          },
          attempts: {
            where: { status: "SUBMITTED" },
            orderBy: { submittedAt: "desc" },
            select: {
              id: true,
              userId: true,
              score: true,
              gradingStatus: true,
              durationSeconds: true,
              submittedAt: true,
              answersJson: true,
              user: {
                select: {
                  fullName: true,
                  classGroup: { select: { name: true } },
                },
              },
            },
          },
        },
      })
    : null;

  const submittedUserIds = new Set(
    selectedQuiz?.attempts.map((s) => s.userId) ?? []
  );
  // Chỉ lọc những học sinh thuộc đúng Khối/Mã lớp được giao đề
  const eligibleStudents = selectedQuiz
    ? students.filter((st) =>
        canUserAccessQuiz(
          {
            role: "STUDENT",
            classGroupId: st.classGroupId,
            classGroup: st.classGroup,
          },
          selectedQuiz
        )
      )
    : [];
  const notSubmittedStudents = eligibleStudents.filter(
    (st) => !submittedUserIds.has(st.id)
  );

  const selectedScaleMax = selectedQuiz
    ? getQuizScaleMax(selectedQuiz.questions)
    : 10;

  // Kiểm tra những bài chờ chấm nào đã có bản nháp AI để giáo viên dễ nhận biết
  const pendingInQuiz =
    selectedQuiz?.attempts.filter((a) => a.gradingStatus === "PENDING_REVIEW") ?? [];
  const aiDraftRows =
    pendingInQuiz.length > 0
      ? await prisma.appSetting.findMany({
          where: { key: { in: pendingInQuiz.map((a) => getAttemptAiDraftKey(a.id)) } },
          select: { key: true },
        })
      : [];
  const aiDraftKeySet = new Set(aiDraftRows.map((r) => r.key));
  const pendingWithoutAiDraft = pendingInQuiz.filter(
    (a) => !aiDraftKeySet.has(getAttemptAiDraftKey(a.id))
  );

  // Phân tích tỷ lệ sai cho các câu trắc nghiệm của đề đang chọn
  const questionStats =
    selectedQuiz?.questions
      .filter((q) => q.questionType === "MCQ")
      .map((q, idx) => {
      let total = 0;
      let wrong = 0;
      for (const sub of selectedQuiz.attempts) {
        try {
          const ans = JSON.parse(sub.answersJson) as Record<string, string>;
          total += 1;
          if (ans[q.id] !== q.correctOption) {
            wrong += 1;
          }
        } catch {
          // ignore
        }
      }
      const wrongRate = total > 0 ? Math.round((wrong / total) * 100) : 0;
      return {
        id: q.id,
        index: idx + 1,
        content: q.contentMarkdown,
        correctOption: q.correctOption,
        wrong,
        total,
        wrongRate,
      };
    }) ?? [];

  const hardestQuestions = [...questionStats]
    .filter((q) => q.wrong > 0)
    .sort((a, b) => b.wrongRate - a.wrongRate);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
            Theo dõi Tiến độ, Bảng điểm & Sao lưu
          </h1>
          <p className="mt-1 text-sm text-[#6B635B]">
            Xem học sinh đã nộp/chưa nộp, chấm bài tự luận, điểm số từng đề và nhận diện câu hỏi sai nhiều.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={
              selectedQuiz
                ? `/api/admin/export-scores?quizId=${selectedQuiz.id}`
                : "/api/admin/export-scores"
            }
            className="inline-flex items-center gap-2 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#244A3F]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Xuất bảng điểm Excel (.csv)
          </a>
          <a
            href="/api/admin/backup"
            className="inline-flex items-center gap-2 rounded-xl bg-[#1F2421] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3A332C]"
          >
            <Download className="h-4 w-4" />
            Sao lưu JSON
          </a>
        </div>
      </div>

      {quizTabs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quizTabs.map((q) => {
            const active = selectedQuiz?.id === q.id;
            return (
              <Link
                key={q.id}
                href={`/quan-tri/thong-ke?quizId=${q.id}`}
                className={`max-w-full break-words rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#9B3B2E] text-white"
                    : "border border-[#E4DBCE] bg-white text-[#3A332C] hover:bg-[#F3ECE1]"
                }`}
              >
                {q.title} ({q._count.attempts} lượt)
              </Link>
            );
          })}
        </div>
      )}

      {!selectedQuiz ? (
        <div className="rounded-2xl border border-[#E8E1D5] bg-white p-8 text-center text-sm text-[#6B635B]">
          Chưa có đề luyện tập nào để thống kê.
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
                  <XCircle className="h-5 w-5 text-amber-600" />
                  Học sinh chưa nộp bài ({notSubmittedStudents.length}/{eligibleStudents.length})
                </h2>
                <span className="rounded-full bg-[#F3ECE1] px-2.5 py-0.5 text-[11px] font-semibold text-[#8F2D22]">
                  {formatTargetClassLabel(selectedQuiz.targetGrade, selectedQuiz.classGroup)}
                </span>
              </div>
              {notSubmittedStudents.length === 0 ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-[#2F5D50]">
                  <CheckCircle2 className="h-4 w-4" /> Tất cả học sinh thuộc phạm vi đề này đều đã nộp bài!
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#F0E9DE] text-sm">
                  {notSubmittedStudents.map((st) => (
                    <li key={st.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="min-w-0 truncate font-medium text-[#1F2421]">{st.fullName}</span>
                      <span className="shrink-0 text-xs text-[#6B635B]">
                        {st.classGroup?.name ?? "Chưa phân lớp"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
              <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#9B3B2E]" />
                Câu hỏi trắc nghiệm sai nhiều
              </h2>
              {hardestQuestions.length === 0 ? (
                <p className="mt-3 text-sm text-[#6B635B]">
                  Chưa có dữ liệu câu trả lời trắc nghiệm sai ở đề này.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5 text-sm">
                  {hardestQuestions.slice(0, 5).map((q) => (
                    <li
                      key={q.id}
                      className="rounded-xl border border-red-100 bg-red-50/60 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#9B3B2E]">Câu {q.index}</span>
                        <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                          Sai {q.wrong}/{q.total} lượt ({q.wrongRate}%)
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#4A433C]">
                        {q.content.replace(/[*_`]/g, "")}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h2 className="font-literary text-lg font-bold text-[#1F2421]">
                Bảng điểm chi tiết ({selectedQuiz.attempts.length} lượt nộp)
              </h2>
              {pendingWithoutAiDraft.length > 0 && (
                <BatchAiGradeButton
                  pendingAttempts={pendingWithoutAiDraft.map((a) => ({
                    id: a.id,
                    studentName: a.user.fullName,
                  }))}
                />
              )}
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFE8DD] text-xs uppercase text-[#6B635B]">
                    <th className="py-2.5 pr-4">Học sinh</th>
                    <th className="py-2.5 pr-4">Lớp</th>
                    <th className="py-2.5 pr-4">Điểm số</th>
                    <th className="py-2.5 pr-4">Trạng thái</th>
                    <th className="py-2.5 pr-4">Thời gian làm</th>
                    <th className="py-2.5 pr-4">Thời điểm nộp</th>
                    <th className="py-2.5">Chấm bài</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4EFE6]">
                  {selectedQuiz.attempts.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-3 pr-4 font-semibold text-[#1F2421]">
                        {sub.user.fullName}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#6B635B]">
                        {sub.user.classGroup?.name ?? "—"}
                      </td>
                      <td className="py-3 pr-4">
                        {sub.gradingStatus === "PENDING_REVIEW" ? (
                          <span className="text-xs font-semibold text-amber-800">—</span>
                        ) : (
                          <span className="rounded-lg bg-[#EDF5F2] px-2.5 py-1 text-xs font-bold text-[#2F5D50]">
                            {formatScore(sub.score)} / {selectedScaleMax}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {sub.gradingStatus === "PENDING_REVIEW" ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">
                              Chờ cô duyệt
                            </span>
                            {aiDraftKeySet.has(getAttemptAiDraftKey(sub.id)) && (
                              <span className="rounded-full border border-[#244F44]/25 bg-[#EAF2EF] px-2 py-0.5 text-[10px] font-bold text-[#244F44]">
                                AI đã chấm nháp
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="rounded-full bg-[#EDF5F2] px-2.5 py-0.5 font-semibold text-[#2F5D50]">
                            Đã công bố
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#6B635B]">
                        {formatDuration(sub.durationSeconds)}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#6B635B]">
                        {formatDateTimeVN(sub.submittedAt)}
                      </td>
                      <td className="py-3">
                        <Link
                          href={`/quan-tri/cham-bai/${sub.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#9B3B2E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7F2E23]"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" />
                          {sub.gradingStatus === "PENDING_REVIEW" ? "Chấm ngay" : "Xem / Sửa điểm"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
