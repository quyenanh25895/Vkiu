import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  createCourse,
  createLesson,
  createMaterial,
  deleteCourse,
  deleteLesson,
  deleteMaterial,
  toggleMaterialPublic,
  updateCourseTarget,
  updateLesson,
  updateMaterial,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { DriveFolderImporter } from "@/components/DriveFolderImporter";
import { AiExamImporter } from "@/components/AiExamImporter";
import { ClassTargetSelector } from "@/components/ClassTargetSelector";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { formatTargetClassLabel, MATERIAL_CATEGORY_LABELS } from "@/lib/utils";
import {
  BookOpen,
  ClipboardList,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminCoursesPage() {
  await requireTeacher();

  const [classGroups, courses, publicMaterials, settings] = await Promise.all([
    prisma.classGroup.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.course.findMany({
      include: {
        classGroup: true,
        lessons: {
          include: { materials: true },
          orderBy: { order: "asc" },
        },
        quizzes: {
          include: { _count: { select: { questions: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { order: "asc" },
    }),
    prisma.material.findMany({
      where: { lessonId: null },
      include: { classGroup: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.appSetting.findMany({
      where: {
        key: { in: ["DRIVE_PUBLIC_FOLDER_URL", "DRIVE_INTERNAL_FOLDER_URL"] },
      },
    }),
  ]);

  const settingMap = new Map(settings.map((s) => [s.key, s.value]));
  const initialPublicFolderUrl =
    settingMap.get("DRIVE_PUBLIC_FOLDER_URL") ??
    process.env.DRIVE_PUBLIC_FOLDER_URL ??
    "";
  const initialInternalFolderUrl =
    settingMap.get("DRIVE_INTERNAL_FOLDER_URL") ??
    process.env.DRIVE_INTERNAL_FOLDER_URL ??
    "";

  const allLessons = courses.flatMap((c) =>
    c.lessons.map((l) => ({ id: l.id, label: `${c.title} — ${l.title}` }))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-literary text-2xl font-bold text-[#1F2421]">
          Quản lý Chuyên đề, Bài giảng & Kho Giáo án
        </h1>
        <p className="mt-1 text-sm text-[#6B635B]">
          Tạo chuyên đề, gắn link video YouTube không công khai và liên kết file giáo án/phiếu bài tập từ Google Drive.
        </p>
      </div>

      {/* Quét tự động toàn bộ file trong 2 Thư mục Google Drive cố định */}
      <DriveFolderImporter
        lessons={allLessons}
        classGroups={classGroups.map((cg) => ({
          id: cg.id,
          name: cg.name,
          gradeLevel: cg.gradeLevel,
          classCode: cg.classCode,
        }))}
        initialPublicFolderUrl={initialPublicFolderUrl}
        initialInternalFolderUrl={initialInternalFolderUrl}
      />

      {/* 3 Block full-width riêng biệt: Chuyên đề -> Bài giảng -> Tài liệu */}
      <div className="space-y-5">
        {/* Block 1: Tạo chuyên đề */}
        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <BookOpen className="h-5 w-5 text-[#9B3B2E]" />
            1. Thêm Chuyên đề
          </h2>
          <AdminActionForm
            action={createCourse}
            successMessage="Đã tạo chuyên đề mới!"
            pendingMessage="Đang tạo chuyên đề..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                name="title"
                required
                placeholder="Tên chuyên đề *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm sm:col-span-3"
              />
              <input
                name="order"
                type="number"
                defaultValue={courses.length + 1}
                placeholder="Thứ tự hiển thị"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <textarea
              name="description"
              rows={2}
              placeholder="Mô tả nội dung chuyên đề"
              className="w-full rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
            />
            <ClassTargetSelector
              classGroups={classGroups.map((cg) => ({
                id: cg.id,
                name: cg.name,
                gradeLevel: cg.gradeLevel,
                classCode: cg.classCode,
              }))}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[#4A433C]">
                <input type="checkbox" name="isPublic" className="rounded" />
                Cho phép khách xem thử công khai
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B3B2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F2E23]"
              >
                <Plus className="h-4 w-4" /> Tạo chuyên đề
              </button>
            </div>
          </AdminActionForm>
        </section>

        {/* Block 2: Tạo bài giảng */}
        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <Video className="h-5 w-5 text-[#2F5D50]" />
            2. Thêm Bài giảng (YouTube)
          </h2>
          <AdminActionForm
            action={createLesson}
            successMessage="Đã thêm bài giảng mới!"
            pendingMessage="Đang thêm bài giảng..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                name="courseId"
                required
                className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-sm"
              >
                <option value="">-- Chọn chuyên đề * --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({formatTargetClassLabel(c.targetGrade, c.classGroup)})
                  </option>
                ))}
              </select>
              <input
                name="title"
                required
                placeholder="Tên bài giảng *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                name="youtubeUrl"
                placeholder="Link YouTube bài giảng (Unlisted)"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm sm:col-span-3"
              />
              <input
                name="order"
                type="number"
                defaultValue={1}
                placeholder="Thứ tự bài"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <textarea
              name="summaryMarkdown"
              rows={3}
              placeholder="Tóm tắt lý thuyết (hỗ trợ Markdown: **in đậm**, - gạch đầu dòng...)"
              className="w-full rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[#4A433C]">
                <input type="checkbox" name="isPublic" className="rounded" />
                Hiển thị làm bài giảng mẫu ở trang chủ
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#244A3F]"
              >
                <Plus className="h-4 w-4" /> Thêm bài giảng
              </button>
            </div>
          </AdminActionForm>
        </section>

        {/* Block 3: Thêm tài liệu Google Drive */}
        <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <FileText className="h-5 w-5 text-amber-700" />
            3. Gắn Tài liệu / Giáo án (Google Drive)
          </h2>
          <AdminActionForm
            action={createMaterial}
            successMessage="Đã lưu liên kết tài liệu!"
            pendingMessage="Đang lưu tài liệu..."
            resetOnSuccess
            showInlineStatus
            className="mt-4 space-y-3"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                name="title"
                required
                placeholder="Tên file giáo án / đề thi *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
              <input
                name="driveUrl"
                type="url"
                required
                placeholder="Link chia sẻ Google Drive *"
                className="w-full min-w-0 rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                name="category"
                className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-sm"
              >
                <option value="LESSON_PLAN">Giáo án / Lý thuyết</option>
                <option value="WORKSHEET">Phiếu bài tập</option>
                <option value="ANSWER_KEY">Đáp án</option>
                <option value="MOCK_EXAM">Đề thi thử</option>
              </select>
              <select
                name="lessonId"
                className="w-full min-w-0 max-w-full rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-sm"
              >
                <option value="">Tài liệu chung (không gắn bài giảng cụ thể)</option>
                {allLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <input
              name="description"
              placeholder="Ghi chú ngắn về tài liệu"
              className="w-full rounded-xl border border-[#D8CEC0] px-3.5 py-2 text-sm"
            />
            <ClassTargetSelector
              classGroups={classGroups.map((cg) => ({
                id: cg.id,
                name: cg.name,
                gradeLevel: cg.gradeLevel,
                classCode: cg.classCode,
              }))}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[#4A433C]">
                <input type="checkbox" name="isPublic" className="rounded" />
                Công khai ở mục Tài liệu miễn phí
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F2421] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3A332C]"
              >
                <Plus className="h-4 w-4" /> Lưu liên kết tài liệu
              </button>
            </div>
          </AdminActionForm>
        </section>
      </div>

      {/* Danh sách chuyên đề & bài giảng */}
      <div className="space-y-4">
        {courses.map((course) => (
          <section
            key={course.id}
            className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE8DD] pb-3">
              <div className="min-w-0 max-w-full flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#F3ECE1] px-2 py-0.5 text-xs font-semibold text-[#9B3B2E]">
                    #{course.order}
                  </span>
                  <h3 className="font-literary text-lg font-bold text-[#1F2421]">
                    {course.title}
                  </h3>
                  <span className="rounded-full bg-[#EDF5F2] px-2.5 py-0.5 text-xs font-semibold text-[#2F5D50]">
                    {formatTargetClassLabel(course.targetGrade, course.classGroup)}
                  </span>
                  {course.isPublic && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                      Công khai
                    </span>
                  )}
                </div>
                {course.description && (
                  <p className="mt-1 text-sm text-[#6B635B]">{course.description}</p>
                )}
                <AdminActionForm
                  action={updateCourseTarget}
                  successMessage="Đã cập nhật lớp áp dụng cho chuyên đề!"
                  pendingMessage="Đang cập nhật..."
                  className="mt-2.5 flex flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="id" value={course.id} />
                  <div className="w-full min-w-0 sm:w-auto sm:min-w-64">
                    <ClassTargetSelector
                      classGroups={classGroups.map((cg) => ({
                        id: cg.id,
                        name: cg.name,
                        gradeLevel: cg.gradeLevel,
                        classCode: cg.classCode,
                      }))}
                      defaultGrade={course.targetGrade}
                      defaultClassGroupId={course.classGroupId ?? ""}
                      compact
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#F3ECE1] px-2.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#E6DAC7]"
                  >
                    Đổi lớp áp dụng
                  </button>
                </AdminActionForm>
              </div>
              <AdminActionForm
                action={deleteCourse}
                successMessage="Đã xóa chuyên đề."
                pendingMessage="Đang xóa chuyên đề..."
              >
                <input type="hidden" name="id" value={course.id} />
                <ConfirmSubmitButton
                  confirmMessage={`Xác nhận XÓA chuyên đề "${course.title}"?\n\nToàn bộ ${course.lessons.length} bài giảng và ghi chú học sinh trong chuyên đề này sẽ bị xóa vĩnh viễn!`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa chuyên đề
                </ConfirmSubmitButton>
              </AdminActionForm>
            </div>

            <div className="mt-3 space-y-2.5">
              {course.lessons.length === 0 ? (
                <p className="text-xs italic text-[#8C837A]">Chưa có bài giảng nào trong chuyên đề này.</p>
              ) : (
                course.lessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 break-words">
                        <span className="text-xs font-semibold text-[#6B635B]">
                          Bài {lesson.order}:
                        </span>{" "}
                        <span className="font-semibold text-[#1F2421]">{lesson.title}</span>
                        {lesson.isPublic && (
                          <span className="ml-2 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Mẫu công khai
                          </span>
                        )}
                      </div>
                      <AdminActionForm
                        action={deleteLesson}
                        successMessage="Đã xóa bài giảng."
                        pendingMessage="Đang xóa bài giảng..."
                        className="shrink-0"
                      >
                        <input type="hidden" name="id" value={lesson.id} />
                        <ConfirmSubmitButton
                          confirmMessage={`Xác nhận xóa bài giảng "${lesson.title}"?`}
                          title="Xóa bài giảng"
                          className="cursor-pointer rounded p-1 text-[#8C837A] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </ConfirmSubmitButton>
                      </AdminActionForm>
                    </div>
                    {lesson.materials.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {lesson.materials.map((mat) => (
                          <div
                            key={mat.id}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#E4DBCE] bg-white px-2.5 py-1 text-xs"
                          >
                            <a
                              href={mat.driveUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-w-0 items-center gap-1 break-words font-medium text-[#2F5D50] hover:underline"
                            >
                              <span className="min-w-0 break-words">{mat.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                            <AdminActionForm
                              action={deleteMaterial}
                              successMessage="Đã gỡ tài liệu."
                              pendingMessage="Đang gỡ tài liệu..."
                              className="shrink-0"
                            >
                              <input type="hidden" name="id" value={mat.id} />
                              <ConfirmSubmitButton
                                confirmMessage={`Gỡ tài liệu "${mat.title}" khỏi hệ thống? (File gốc trên Google Drive vẫn được giữ nguyên.)`}
                                title="Xóa tài liệu"
                                className="cursor-pointer text-[#9A9188] hover:text-red-600"
                              >
                                ×
                              </ConfirmSubmitButton>
                            </AdminActionForm>
                          </div>
                        ))}
                      </div>
                    )}

                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-semibold text-[#2F5D50] hover:underline">
                        Sửa bài giảng (Link YouTube / Tóm tắt)
                      </summary>
                      <AdminActionForm
                        action={updateLesson}
                        successMessage="Đã lưu thay đổi bài giảng!"
                        pendingMessage="Đang lưu bài giảng..."
                        showInlineStatus
                        className="mt-2 grid gap-2 rounded-xl border border-[#E4DBCE] bg-white p-3 sm:grid-cols-4"
                      >
                        <input type="hidden" name="id" value={lesson.id} />
                        <input
                          name="title"
                          required
                          defaultValue={lesson.title}
                          placeholder="Tên bài giảng"
                          className="w-full min-w-0 rounded-lg border border-[#D8CEC0] px-2.5 py-1.5 text-xs sm:col-span-3"
                        />
                        <input
                          name="order"
                          type="number"
                          defaultValue={lesson.order}
                          placeholder="Thứ tự"
                          className="w-full min-w-0 rounded-lg border border-[#D8CEC0] px-2.5 py-1.5 text-xs"
                        />
                        <input
                          name="youtubeUrl"
                          defaultValue={lesson.youtubeUrl ?? ""}
                          placeholder="Link YouTube"
                          className="w-full min-w-0 rounded-lg border border-[#D8CEC0] px-2.5 py-1.5 text-xs sm:col-span-4"
                        />
                        <textarea
                          name="summaryMarkdown"
                          rows={3}
                          defaultValue={lesson.summaryMarkdown}
                          placeholder="Tóm tắt lý thuyết"
                          className="w-full min-w-0 rounded-lg border border-[#D8CEC0] px-2.5 py-1.5 text-xs sm:col-span-4"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-4">
                          <label className="flex items-center gap-1.5 text-xs text-[#4A433C]">
                            <input
                              type="checkbox"
                              name="isPublic"
                              defaultChecked={lesson.isPublic}
                            />
                            Hiển thị mẫu ở trang chủ
                          </label>
                          <button
                            type="submit"
                            className="rounded-lg bg-[#2F5D50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#244A3F]"
                          >
                            Lưu bài giảng
                          </button>
                        </div>
                      </AdminActionForm>
                    </details>
                  </div>
                ))
              )}
            </div>

            {/* Đề luyện tập của chuyên đề & Tạo đề nhanh bằng AI ngay trong chuyên đề */}
            <div className="mt-4 border-t border-[#EFE8DD] pt-4 space-y-3">
              {course.quizzes.length > 0 && (
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6B635B]">
                    <ClipboardList className="h-3.5 w-3.5 text-[#9B3B2E]" />
                    Đề luyện tập thuộc chuyên đề ({course.quizzes.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {course.quizzes.map((qz) => (
                      <Link
                        key={qz.id}
                        href={`/quan-tri/de-thi/${qz.id}`}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#E4DBCE] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1F2421] hover:border-[#9B3B2E] hover:text-[#9B3B2E] transition-colors"
                      >
                        <span className="min-w-0 break-words">{qz.title}</span>
                        <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] text-[#6B635B]">
                          {qz._count.questions} câu
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <details className="group">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-xl border border-[#9B3B2E]/30 bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#9B3B2E] hover:bg-[#FAF3E9]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Tạo đề nhanh bằng AI (Word / PDF / Ảnh) cho chuyên đề này
                </summary>
                <div className="mt-3">
                  <AiExamImporter
                    fixedCourseId={course.id}
                    fixedCourseTitle={course.title}
                    compact
                  />
                </div>
              </details>
            </div>
          </section>
        ))}
      </div>

      {/* Kho tài liệu chung (không gắn bài giảng cụ thể) */}
      <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
        <h2 className="font-literary text-lg font-bold text-[#1F2421]">
          Tài liệu chung & Đề thi thử ({publicMaterials.length})
        </h2>
        <div className="mt-3 divide-y divide-[#F0E9DE]">
          {publicMaterials.map((mat) => (
            <div key={mat.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <a
                    href={mat.driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 break-words font-semibold text-[#1F2421] hover:text-[#9B3B2E]"
                  >
                    <span className="break-words">{mat.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                  <p className="text-xs text-[#6B635B]">
                    {MATERIAL_CATEGORY_LABELS[mat.category] ?? mat.category} •{" "}
                    {mat.isPublic ? "Công khai (Khách)" : "Nội bộ (Học sinh)"} •{" "}
                    <strong className="text-[#2F5D50]">
                      {formatTargetClassLabel(mat.targetGrade, mat.classGroup)}
                    </strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <AdminActionForm
                    action={toggleMaterialPublic}
                    successMessage={
                      mat.isPublic
                        ? "Đã chuyển tài liệu sang Nội bộ lớp học."
                        : "Đã chuyển tài liệu sang Công khai."
                    }
                    pendingMessage="Đang cập nhật quyền xem..."
                  >
                    <input type="hidden" name="id" value={mat.id} />
                    <input type="hidden" name="isPublic" value={mat.isPublic ? "false" : "true"} />
                    <button
                      type="submit"
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        mat.isPublic
                          ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                          : "bg-[#EDF5F2] text-[#2F5D50] hover:bg-[#DCECE6]"
                      }`}
                    >
                      {mat.isPublic ? (
                        <>
                          <Globe className="h-3 w-3" /> Công khai
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" /> Nội bộ
                        </>
                      )}
                    </button>
                  </AdminActionForm>
                  <AdminActionForm
                    action={deleteMaterial}
                    successMessage="Đã xóa liên kết tài liệu."
                    pendingMessage="Đang xóa tài liệu..."
                  >
                    <input type="hidden" name="id" value={mat.id} />
                    <ConfirmSubmitButton
                      confirmMessage={`Xóa liên kết tài liệu "${mat.title}"? (File gốc trên Google Drive vẫn được giữ nguyên.)`}
                      title="Xóa tài liệu"
                      className="cursor-pointer rounded-lg p-1.5 text-[#8C837A] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </ConfirmSubmitButton>
                  </AdminActionForm>
                </div>
              </div>

              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-semibold text-[#9B3B2E] hover:underline">
                  Chỉnh sửa thông tin tài liệu này
                </summary>
                <AdminActionForm
                  action={updateMaterial}
                  successMessage="Đã lưu thay đổi tài liệu!"
                  pendingMessage="Đang lưu tài liệu..."
                  showInlineStatus
                  className="mt-2 grid gap-2 rounded-xl border border-[#EFE8DD] bg-[#FAF7F2] p-3 sm:grid-cols-2"
                >
                  <input type="hidden" name="id" value={mat.id} />
                  <input
                    name="title"
                    required
                    defaultValue={mat.title}
                    placeholder="Tên tài liệu"
                    className="w-full min-w-0 rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    name="driveUrl"
                    required
                    defaultValue={mat.driveUrl}
                    placeholder="Link Google Drive"
                    className="w-full min-w-0 rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1.5 text-xs"
                  />
                  <select
                    name="category"
                    defaultValue={mat.category}
                    className="w-full min-w-0 max-w-full rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="LESSON_PLAN">Giáo án / Lý thuyết</option>
                    <option value="WORKSHEET">Phiếu bài tập</option>
                    <option value="ANSWER_KEY">Đáp án</option>
                    <option value="MOCK_EXAM">Đề thi thử</option>
                  </select>
                  <select
                    name="lessonId"
                    defaultValue={mat.lessonId ?? ""}
                    className="w-full min-w-0 max-w-full rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Tài liệu chung</option>
                    {allLessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <input
                    name="description"
                    defaultValue={mat.description}
                    placeholder="Mô tả ngắn"
                    className="w-full min-w-0 rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1.5 text-xs sm:col-span-2"
                  />
                  <div className="min-w-0 sm:col-span-2">
                    <ClassTargetSelector
                      classGroups={classGroups.map((cg) => ({
                        id: cg.id,
                        name: cg.name,
                        gradeLevel: cg.gradeLevel,
                        classCode: cg.classCode,
                      }))}
                      defaultGrade={mat.targetGrade}
                      defaultClassGroupId={mat.classGroupId ?? ""}
                      compact
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                    <label className="flex items-center gap-1.5 text-xs text-[#4A433C]">
                      <input type="checkbox" name="isPublic" defaultChecked={mat.isPublic} />
                      Công khai cho khách
                    </label>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#2F5D50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#244A3F]"
                    >
                      Lưu thay đổi
                    </button>
                  </div>
                </AdminActionForm>
              </details>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
