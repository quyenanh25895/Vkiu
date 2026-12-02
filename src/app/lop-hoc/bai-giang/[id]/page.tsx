import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-guard";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { StudentNoteBox } from "@/components/StudentNoteBox";
import { MaterialCard } from "@/components/MaterialCard";
import { getYouTubeEmbedUrl } from "@/lib/utils";
import { ArrowLeft, FileDown, PlayCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LessonDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireAuth();
  const { id } = await params;

  const lesson = await prisma.lesson.findUnique({
    where: { id },
    include: {
      course: {
        include: {
          lessons: { orderBy: { order: "asc" } },
        },
      },
      materials: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!lesson) notFound();

  // Kiểm tra quyền theo Khối lớp & Mã lớp (skill gdrive-material-manager & rbac-route-guard)
  const studentGrade = user.classGroup?.gradeLevel ?? "";
  const canAccessCourse =
    user.role === "TEACHER" ||
    lesson.course.isPublic ||
    (lesson.course.classGroupId === null && lesson.course.targetGrade === "") ||
    (lesson.course.classGroupId === null &&
      studentGrade !== "" &&
      lesson.course.targetGrade === studentGrade) ||
    lesson.course.classGroupId === user.classGroupId;

  if (!canAccessCourse) {
    redirect("/lop-hoc?denied=1");
  }

  const note = await prisma.studentNote.findUnique({
    where: {
      userId_lessonId: {
        userId: user.id,
        lessonId: lesson.id,
      },
    },
  });

  const embedUrl = getYouTubeEmbedUrl(lesson.youtubeUrl);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Link
          href="/lop-hoc"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B3B2E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại Bảng điều khiển lớp học
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border border-[#E8E1D5] bg-white shadow-xs">
              {embedUrl ? (
                <div className="aspect-video w-full bg-[#1F2421]">
                  <iframe
                    src={embedUrl}
                    title={lesson.title}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center bg-[#F3ECE1] p-6 text-center text-[#6B635B]">
                  <PlayCircle className="h-12 w-12 text-[#9B3B2E]" />
                  <p className="mt-2 text-sm">Bài giảng này chưa gắn video YouTube.</p>
                </div>
              )}

              <div className="p-5 sm:p-6">
                <span className="text-xs font-semibold text-[#2F5D50]">
                  {lesson.course.title}
                </span>
                <h1 className="font-literary mt-1 text-2xl font-bold text-[#1F2421]">
                  {lesson.title}
                </h1>

                {lesson.summaryMarkdown && (
                  <div className="mt-5 border-t border-[#EFE8DD] pt-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#9B3B2E]">
                      Tóm tắt lý thuyết trọng tâm
                    </h2>
                    <MarkdownRenderer
                      content={lesson.summaryMarkdown}
                      className="mt-2 text-sm sm:text-base"
                    />
                  </div>
                )}
              </div>
            </div>

            <StudentNoteBox lessonId={lesson.id} initialContent={note?.content ?? ""} />
          </div>

          <aside className="space-y-6 lg:col-span-4">
            <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
              <h2 className="font-literary flex items-center gap-2 text-base font-bold text-[#1F2421]">
                <FileDown className="h-4 w-4 text-[#9B3B2E]" />
                Giáo án & Phiếu bài tập
              </h2>
              {lesson.materials.length === 0 ? (
                <p className="mt-3 text-xs text-[#6B635B]">
                  Chưa có file tài liệu đính kèm cho bài học này.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {lesson.materials.map((mat) => (
                    <MaterialCard
                      key={mat.id}
                      title={mat.title}
                      category={mat.category}
                      description={mat.description}
                      driveUrl={mat.driveUrl}
                      driveFileId={mat.driveFileId}
                      compact
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
              <h2 className="font-literary text-base font-bold text-[#1F2421]">
                Các bài học trong chuyên đề
              </h2>
              <ul className="mt-3 space-y-1.5">
                {lesson.course.lessons.map((item) => {
                  const isCurrent = item.id === lesson.id;
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/lop-hoc/bai-giang/${item.id}`}
                        className={`block rounded-xl px-3 py-2 text-sm transition-colors ${
                          isCurrent
                            ? "bg-[#9B3B2E] font-semibold text-white"
                            : "text-[#3A332C] hover:bg-[#F3ECE1]"
                        }`}
                      >
                        {item.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
