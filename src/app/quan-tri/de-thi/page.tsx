import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { createQuiz, deleteQuiz } from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { AiExamImporter } from "@/components/AiExamImporter";
import { ClassTargetSelector } from "@/components/ClassTargetSelector";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { ANSWER_REVEAL_LABELS } from "@/lib/quiz-access";
import { formatDateTimeVN, formatTargetClassLabel } from "@/lib/utils";
import { ClipboardList, Clock, Edit3, Gamepad2, Plus, Trash2, Users } from "lucide-react";

export const dynamic = "force-dynamic";

const EXAM_TYPE_LABELS: Record<string, string> = {
  ESSAY: "Đọc hiểu / Tự luận",
  MIXED: "Kết hợp (Đọc hiểu + Trắc nghiệm)",
  MCQ: "Trắc nghiệm",
};

export default async function AdminQuizzesPage() {
  await requireTeacher();

  const [courses, classGroups, quizzes] = await Promise.all([
    prisma.course.findMany({
      include: { classGroup: { select: { gradeLevel: true } } },
      orderBy: { order: "asc" },
    }),
    prisma.classGroup.findMany({ orderBy: [{ gradeLevel: "desc" }, { classCode: "asc" }] }),
    prisma.quiz.findMany({
      include: {
        course: true,
        classGroup: true,
        _count: {
          select: {
            questions: true,
            attempts: { where: { status: "SUBMITTED" } },
            gameRooms: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const classGroupOptions = classGroups.map((cg) => ({
    id: cg.id,
    name: cg.name,
    gradeLevel: cg.gradeLevel,
    classCode: cg.classCode,
  }));

  const courseOptions = courses.map((c) => ({
    id: c.id,
    title: c.title,
    targetGrade: c.targetGrade,
    classGroupId: c.classGroupId,
    classGroupGrade: c.classGroup?.gradeLevel ?? "",
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
          Ngân hàng Đề luyện tập & Câu hỏi
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Tạo đề trắc nghiệm, cấu hình thời gian làm bài, số lần làm lại và thời điểm mở/đóng đề.
        </p>
      </div>

      {/* Tạo đề nhanh từ Word / PDF / Ảnh */}
      <AiExamImporter
        courses={courseOptions}
        classGroups={classGroupOptions}
      />

      {/* Form tạo đề mới thủ công */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
          <ClipboardList className="h-5 w-5 text-[#9B3B2E]" />
          Tạo đề luyện tập mới
        </h2>
        <AdminActionForm
          action={createQuiz}
          successMessage="Đã tạo đề luyện tập mới!"
          pendingMessage="Đang tạo đề luyện tập..."
          resetOnSuccess
          showInlineStatus
          className="mt-4 grid gap-3 sm:grid-cols-2"
        >
          <input
            name="title"
            required
            placeholder="Tên đề luyện tập (VD: Đề Đọc hiểu & Nghị luận văn học số 01) *"
            className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm sm:col-span-2"
          />
          <select
            name="examType"
            defaultValue="ESSAY"
            className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm font-medium sm:col-span-2"
          >
            <option value="ESSAY">Đề Đọc hiểu / Tự luận Ngữ văn</option>
            <option value="MIXED">Đề Kết hợp (Đọc hiểu Tự luận + Trắc nghiệm)</option>
            <option value="MCQ">Đề chỉ Trắc nghiệm (A-D)</option>
          </select>
          <div className="min-w-0 sm:col-span-2">
            <ClassTargetSelector
              classGroups={classGroupOptions}
              courses={courseOptions}
            />
          </div>
          <textarea
            name="description"
            rows={2}
            placeholder="Mô tả hoặc lưu ý cho học sinh trước khi làm bài"
            className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm sm:col-span-2"
          />
          <textarea
            name="passageMarkdown"
            rows={4}
            placeholder="Ngữ liệu Đọc hiểu chung cho cả đề (dán đoạn thơ, văn bản đọc hiểu... — có thể để trống hoặc sửa sau)"
            className="w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] px-3 py-2 text-sm sm:col-span-2"
          />
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-2">
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-[#6B635B]">
                Thời gian (phút)
              </label>
              <input
                name="durationMinutes"
                type="number"
                min={1}
                defaultValue={45}
                className="mt-0.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-[#6B635B]">
                Số lần làm tối đa
              </label>
              <input
                name="maxAttempts"
                type="number"
                min={1}
                defaultValue={3}
                className="mt-0.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="min-w-0">
            <label className="block text-[11px] font-medium text-[#6B635B]">
              Thời điểm mở đề (tùy chọn)
            </label>
            <input
              name="openAt"
              type="datetime-local"
              className="mt-0.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[11px] font-medium text-[#6B635B]">
              Thời điểm đóng đề (tùy chọn)
            </label>
            <input
              name="closeAt"
              type="datetime-local"
              className="mt-0.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
            />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <label className="block text-[11px] font-medium text-[#6B635B]">
              Chế độ công bố đáp án & Hướng dẫn chấm (barem)
            </label>
            <select
              name="answerRevealMode"
              defaultValue="AUTO"
              className="mt-0.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
            >
              {Object.entries(ANSWER_REVEAL_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B3B2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23]"
            >
              <Plus className="h-4 w-4" /> Tạo đề luyện tập
            </button>
          </div>
        </AdminActionForm>
      </section>

      {/* Danh sách đề */}
      <div className="grid gap-4 md:grid-cols-2">
        {quizzes.map((quiz) => (
          <article
            key={quiz.id}
            className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
          >
            <div className="min-w-0">
              {quiz.course && (
                <span className="break-words text-xs font-semibold text-[#2F5D50]">{quiz.course.title}</span>
              )}
              <h3 className="font-literary mt-1 break-words text-lg font-bold text-[#1F2421]">
                {quiz.title}
              </h3>
              {quiz.description && (
                <p className="mt-1.5 break-words text-sm text-[#544C44]">{quiz.description}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#6B635B]">
                {quiz.isGameOnly && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#B8925A]/60 bg-[#FAF5EA] px-2.5 py-1 font-semibold text-[#8F2D22]">
                    <Gamepad2 className="h-3.5 w-3.5" />
                    Đấu trường Game (Ẩn khỏi Lớp học)
                  </span>
                )}
                {(!quiz.isGameOnly || quiz.targetGrade || quiz.classGroup) && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#9B3B2E]/10 px-2.5 py-1 font-semibold text-[#9B3B2E]">
                    <Users className="h-3.5 w-3.5" />
                    {formatTargetClassLabel(quiz.targetGrade, quiz.classGroup)}
                  </span>
                )}
                <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-semibold text-amber-900">
                  {EXAM_TYPE_LABELS[quiz.examType] ?? quiz.examType}
                </span>
                {!quiz.isGameOnly && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3ECE1] px-2.5 py-1 font-medium text-[#3A332C]">
                    <Clock className="h-3.5 w-3.5" /> {quiz.durationMinutes} phút
                  </span>
                )}
                <span className="rounded-lg bg-[#F3ECE1] px-2.5 py-1 font-medium text-[#3A332C]">
                  {quiz._count.questions} câu hỏi
                </span>
                {quiz._count.gameRooms > 0 && (
                  <span className="rounded-lg bg-[#FAF5EA] px-2.5 py-1 font-medium text-[#8F2D22]">
                    {quiz._count.gameRooms} phòng Game
                  </span>
                )}
                {!quiz.isGameOnly && (
                  <>
                    <span className="rounded-lg bg-[#EDF5F2] px-2.5 py-1 font-medium text-[#2F5D50]">
                      {quiz._count.attempts} lượt nộp
                    </span>
                    <span className="rounded-lg bg-[#F3ECE1] px-2.5 py-1">
                      Tối đa {quiz.maxAttempts} lần
                    </span>
                  </>
                )}
              </div>
              {(quiz.openAt || quiz.closeAt) && (
                <p className="mt-2 text-xs text-[#8C837A]">
                  Mở: {formatDateTimeVN(quiz.openAt)} • Đóng: {formatDateTimeVN(quiz.closeAt)}
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DD] pt-3">
              <Link
                href={`/quan-tri/de-thi/${quiz.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#244A3F]"
              >
                <Edit3 className="h-3.5 w-3.5" /> Soạn / Nhập câu hỏi ({quiz._count.questions})
              </Link>
              <AdminActionForm
                action={deleteQuiz}
                successMessage="Đã xóa đề luyện tập."
                pendingMessage="Đang xóa đề..."
              >
                <input type="hidden" name="id" value={quiz.id} />
                <ConfirmSubmitButton
                  confirmMessage={`Xác nhận XÓA VĨNH VIỄN đề "${quiz.title}"?\n\nToàn bộ ${quiz._count.questions} câu hỏi, ${quiz._count.attempts} lượt bài làm học sinh${quiz._count.gameRooms > 0 ? ` và ${quiz._count.gameRooms} phòng Đấu trường Game (kèm bảng xếp hạng)` : ""} thuộc đề này sẽ bị xóa và không thể khôi phục!`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa đề
                </ConfirmSubmitButton>
              </AdminActionForm>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
