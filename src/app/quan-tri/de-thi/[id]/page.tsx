import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  importQuestionsCsv,
  updateQuizPassage,
  updateQuizSettings,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { BulkQuestionImporter } from "@/components/BulkQuestionImporter";
import { AiExamImporter } from "@/components/AiExamImporter";
import { QuestionForm } from "@/components/QuestionForm";
import { EditableSectionHeader } from "@/components/EditableSectionHeader";
import { EditableQuestionCard } from "@/components/EditableQuestionCard";
import { ClassTargetSelector } from "@/components/ClassTargetSelector";
import { QuizRubricManager } from "@/components/QuizRubricManager";
import { getQuizRubric } from "@/lib/ai-grading";
import {
  ANSWER_REVEAL_LABELS,
  getQuizRevealMode,
  getQuizShuffleSettings,
} from "@/lib/quiz-access";
import { groupQuestionsBySection } from "@/lib/utils";
import { ArrowLeft, BookOpenText, Save, Settings2, Upload } from "lucide-react";

export const dynamic = "force-dynamic";

function toDateTimeLocal(date: Date | null): string {
  if (!date) return "";
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default async function AdminQuizDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireTeacher();
  const { id } = await params;

  const [quiz, courses, classGroups, revealMode, shuffleSettings, initialRubric] =
    await Promise.all([
    prisma.quiz.findUnique({
      where: { id },
      include: {
        course: true,
        questions: { orderBy: { order: "asc" } },
      },
    }),
    prisma.course.findMany({
      include: { classGroup: { select: { gradeLevel: true } } },
      orderBy: { order: "asc" },
    }),
    prisma.classGroup.findMany({
      orderBy: [{ gradeLevel: "desc" }, { classCode: "asc" }],
    }),
    getQuizRevealMode(id),
    getQuizShuffleSettings(id),
    getQuizRubric(id),
  ]);

  if (!quiz) notFound();

  const totalMaxScore = quiz.questions.reduce((acc, q) => acc + q.maxScore, 0);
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

  const csvTemplateDataUri =
    "data:text/csv;charset=utf-8," +
    encodeURIComponent(
      "content,optionA,optionB,optionC,optionD,correctOption,explanation,imageUrl\n" +
        '"Tác giả của Truyện Kiều là ai?","Nguyễn Trãi","Nguyễn Du","Hồ Xuân Hương","Nguyễn Đình Chiểu","B","Nguyễn Du là đại thi hào dân tộc, tác giả kiệt tác Truyện Kiều.",""\n'
    );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/quan-tri/de-thi"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B3B2E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại danh sách đề
        </Link>
        <h1 className="font-literary mt-2 text-2xl font-bold text-[#1F2421]">
          {quiz.title}
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Thời gian: {quiz.durationMinutes} phút • Tối đa {quiz.maxAttempts} lần làm • Hiện có{" "}
          <strong>{quiz.questions.length} câu hỏi</strong> (Tổng thang điểm:{" "}
          <strong>{totalMaxScore} điểm</strong>)
        </p>
      </div>

      {/* Chỉnh sửa thông tin cơ bản, thời gian, lịch mở/đóng & phân lớp của đề */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <details>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-[#1F2421]">
            <Settings2 className="h-4 w-4 text-[#9B3B2E]" />
            Chỉnh sửa tên đề, thời gian làm bài, lịch mở/đóng & phân Khối/Mã lớp
          </summary>
          <AdminActionForm
            action={updateQuizSettings}
            successMessage="Đã lưu cài đặt đề thi & cấu hình trộn đề!"
            pendingMessage="Đang lưu thông tin đề..."
            showInlineStatus
            className="mt-4 grid gap-3 sm:grid-cols-2"
          >
            <input type="hidden" name="quizId" value={quiz.id} />
            <input
              name="title"
              required
              defaultValue={quiz.title}
              placeholder="Tên đề luyện tập"
              className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm sm:col-span-2"
            />
            <textarea
              name="description"
              rows={2}
              defaultValue={quiz.description}
              placeholder="Mô tả / lưu ý cho học sinh"
              className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-2 text-sm sm:col-span-2"
            />
            <div className="min-w-0 sm:col-span-2">
              <ClassTargetSelector
                classGroups={classGroupOptions}
                courses={courseOptions}
                defaultGrade={quiz.targetGrade}
                defaultClassGroupId={quiz.classGroupId ?? ""}
                defaultCourseId={quiz.courseId ?? ""}
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-[#6B635B]">
                Thời gian (phút)
              </label>
              <input
                name="durationMinutes"
                type="number"
                min={1}
                defaultValue={quiz.durationMinutes}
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
                defaultValue={quiz.maxAttempts}
                className="mt-0.5 w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-[#6B635B]">
                Thời điểm mở đề
              </label>
              <input
                name="openAt"
                type="datetime-local"
                defaultValue={toDateTimeLocal(quiz.openAt)}
                className="mt-0.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-[#6B635B]">
                Thời điểm đóng đề
              </label>
              <input
                name="closeAt"
                type="datetime-local"
                defaultValue={toDateTimeLocal(quiz.closeAt)}
                className="mt-0.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] px-3 py-1.5 text-sm"
              />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#6B635B]">
                Chế độ công bố đáp án & Hướng dẫn chấm (barem)
              </label>
              <select
                name="answerRevealMode"
                defaultValue={revealMode}
                className="mt-0.5 w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm"
              >
                {Object.entries(ANSWER_REVEAL_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-3 text-xs text-[#4A433C] sm:col-span-2">
              <p className="font-semibold text-[#1F2421]">
                Chống nhìn bài (Trộn đề theo từng lượt thi)
              </p>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  name="shuffleQuestions"
                  defaultChecked={shuffleSettings.shuffleQuestions}
                  className="h-4 w-4 rounded border-[#C8B9A3] accent-[#8F2D22]"
                />
                <span>
                  Trộn thứ tự câu hỏi Trắc nghiệm{" "}
                  <em className="text-[#6B635B]">
                    (tự giữ nguyên ngữ liệu đọc hiểu & thứ tự câu Tự luận)
                  </em>
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  name="shuffleOptions"
                  defaultChecked={shuffleSettings.shuffleOptions}
                  className="h-4 w-4 rounded border-[#C8B9A3] accent-[#8F2D22]"
                />
                <span>
                  Trộn thứ tự đáp án A–D{" "}
                  <em className="text-[#6B635B]">
                    (tự bỏ qua câu có lựa chọn kiểu &ldquo;Cả A và B&rdquo;)
                  </em>
                </span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2 text-xs font-semibold text-white hover:bg-[#244A3F]"
              >
                <Save className="h-3.5 w-3.5" /> Lưu thông tin đề
              </button>
            </div>
          </AdminActionForm>
        </details>
      </section>

      {/* Barem / Hướng dẫn chấm dùng cho AI Trợ giảng chấm sơ bộ */}
      <QuizRubricManager quizId={quiz.id} initialRubric={initialRubric} />

      {/* AI Gemini bóc câu hỏi & ngữ liệu từ Word / PDF / Ảnh thẳng vào đề này */}
      <AiExamImporter targetQuizId={quiz.id} compact />

      {/* Ngữ liệu Đọc hiểu chung cho cả đề */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
          <BookOpenText className="h-5 w-5 text-[#9B3B2E]" />
          Ngữ liệu Đọc hiểu chung của đề (Thơ / Văn bản trích dẫn)
        </h2>
        <p className="mt-1 text-xs text-[#6B635B]">
          Ngữ liệu này sẽ hiển thị nổi bật ở đầu trang làm bài để học sinh đọc và trả lời các câu hỏi Đọc hiểu / Làm văn bên dưới.
        </p>
        <AdminActionForm
          action={updateQuizPassage}
          successMessage="Đã lưu loại đề và ngữ liệu đọc hiểu chung!"
          pendingMessage="Đang lưu ngữ liệu..."
          showInlineStatus
          className="mt-3 space-y-3"
        >
          <input type="hidden" name="quizId" value={quiz.id} />
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-[#4A433C]">Loại đề:</label>
            <select
              name="examType"
              defaultValue={quiz.examType}
              className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-1.5 text-xs font-semibold sm:w-auto"
            >
              <option value="ESSAY">Đọc hiểu / Tự luận Ngữ văn</option>
              <option value="MIXED">Kết hợp (Đọc hiểu Tự luận + Trắc nghiệm)</option>
              <option value="MCQ">Chỉ Trắc nghiệm</option>
            </select>
          </div>
          <textarea
            name="passageMarkdown"
            rows={6}
            defaultValue={quiz.passageMarkdown}
            placeholder="Dán đoạn thơ, văn bản đọc hiểu (hỗ trợ Markdown: > trích dẫn, *in nghiêng*, **in đậm**)..."
            className="w-full rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] p-3 text-sm focus:border-[#9B3B2E] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F2421] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A332C]"
          >
            <Save className="h-3.5 w-3.5" /> Lưu Ngữ liệu đọc hiểu
          </button>
        </AdminActionForm>
      </section>

      {/* Form thêm từng câu hỏi (Tự luận hoặc Trắc nghiệm) & Nhập CSV */}
      <div className="grid gap-6 lg:grid-cols-3">
        <QuestionForm
          quizId={quiz.id}
          defaultType={quiz.examType === "MCQ" ? "MCQ" : "ESSAY"}
        />

        <section className="min-w-0 rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <Upload className="h-5 w-5 text-[#2F5D50]" />
            Nhập trắc nghiệm (CSV)
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#544C44]">
            Tải file CSV mẫu để nhập nhanh hàng loạt câu trắc nghiệm từ Excel/Google Sheets.
          </p>
          <a
            href={csvTemplateDataUri}
            download="mau-nhap-cau-hoi.csv"
            className="mt-3 inline-block rounded-lg border border-[#2F5D50]/30 bg-[#EDF5F2] px-3 py-1.5 text-xs font-semibold text-[#2F5D50] hover:bg-[#DCECE6]"
          >
            ↓ Tải file CSV mẫu
          </a>

          <AdminActionForm
            action={importQuestionsCsv}
            successMessage="Đã nhập câu hỏi từ file CSV!"
            pendingMessage="Đang nhập câu hỏi từ CSV..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <input type="hidden" name="quizId" value={quiz.id} />
            <input
              type="file"
              name="csvFile"
              accept=".csv,text/csv"
              required
              className="block w-full min-w-0 max-w-full overflow-hidden text-xs text-[#544C44] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F3ECE1] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#3A332C]"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2F5D50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#244A3F]"
            >
              <Upload className="h-4 w-4" /> Nhập câu hỏi từ CSV
            </button>
          </AdminActionForm>
        </section>
      </div>

      {/* Nhập nhanh hàng loạt bằng Copy-Paste / Word / PDF / Ảnh */}
      <BulkQuestionImporter quizId={quiz.id} />

      {/* Danh sách câu hỏi hiện có — gom gọn từng đề con cùng ngữ liệu riêng */}
      <section className="space-y-5">
        <h2 className="font-literary text-lg font-bold text-[#1F2421]">
          Danh sách câu hỏi ({quiz.questions.length})
        </h2>
        {quiz.questions.length === 0 ? (
          <p className="rounded-2xl border border-[#E8E1D5] bg-white p-6 text-sm text-[#6B635B]">
            Đề này chưa có câu hỏi nào. Hãy thêm câu hỏi Tự luận/Đọc hiểu hoặc Trắc nghiệm ở trên.
          </p>
        ) : (
          groupQuestionsBySection(quiz.questions).map((group, gIdx) => (
            <div
              key={gIdx}
              className={`space-y-3 ${
                group.sectionTitle || group.sectionPassage
                  ? "rounded-3xl border-2 border-[#D8CEC0] bg-[#FFFDF9] p-4 sm:p-5"
                  : ""
              }`}
            >
              {(group.sectionTitle || group.sectionPassage) && (
                <EditableSectionHeader
                  quizId={quiz.id}
                  questionIds={group.items.map((it) => it.question.id)}
                  initialTitle={group.sectionTitle}
                  initialPassage={group.sectionPassage}
                />
              )}

              {group.items.map(({ question: q, globalIndex }, localIdx) => (
                <EditableQuestionCard
                  key={q.id}
                  quizId={quiz.id}
                  displayNumber={group.sectionTitle ? localIdx + 1 : globalIndex + 1}
                  question={q}
                />
              ))}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
