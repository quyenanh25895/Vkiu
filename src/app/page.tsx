import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ConsultationForm } from "@/components/ConsultationForm";
import { getSiteSettings } from "@/lib/site-settings";
import { getYouTubeEmbedUrl } from "@/lib/utils";
import {
  Award,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  FileText,
  GraduationCap,
  PlayCircle,
  Sparkles,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [announcements, classGroups, sampleLessons, publicMaterialsCount, settings] =
    await Promise.all([
      prisma.announcement.findMany({
        where: { isPublic: true },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: 4,
      }),
      prisma.classGroup.findMany({
        orderBy: { createdAt: "asc" },
      }),
      prisma.lesson.findMany({
        where: { isPublic: true },
        include: { course: true },
        orderBy: { order: "asc" },
        take: 2,
      }),
      prisma.material.count({ where: { isPublic: true } }),
      getSiteSettings(),
    ]);

  const teacherInitials = settings.teacherName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#E8E1D5] bg-gradient-to-b from-[#F5EFE6] to-[#FAF7F2]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9B3B2E]/25 bg-[#9B3B2E]/10 px-3.5 py-1 text-xs font-semibold text-[#9B3B2E]">
                <Sparkles className="h-3.5 w-3.5" />
                Lớp Ngữ văn quy mô nhỏ — Kèm sát từng bài viết
              </span>
              <h1 className="font-literary mt-4 text-3xl font-bold leading-tight text-[#1F2421] sm:text-5xl">
                Học Ngữ văn bằng tư duy sâu sắc, cảm thụ chân thành và phương pháp rõ ràng
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#544C44] sm:text-lg">
                Nền tảng học tập trực tuyến đồng hành cùng học sinh lớp học thêm của{" "}
                <strong className="text-[#1F2421]">{settings.teacherName}</strong>: xem lại bài giảng video,
                tải giáo án chọn lọc và luyện tập Đọc hiểu – Tự luận – Trắc nghiệm mọi lúc mọi nơi.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/lop-hoc"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#9B3B2E] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#7F2E23] transition-colors"
                >
                  <GraduationCap className="h-4 w-4" />
                  Vào khu vực Lớp học
                </Link>
                <Link
                  href="/tai-lieu-mien-phi"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D4C8B8] bg-white px-5 py-3 text-sm font-semibold text-[#2C2824] hover:bg-[#F3ECE1] transition-colors"
                >
                  <FileText className="h-4 w-4 text-[#2F5D50]" />
                  Kho tài liệu miễn phí ({publicMaterialsCount})
                </Link>
              </div>

              <div className="mt-8 grid grid-cols-3 gap-4 border-t border-[#E4DBCE] pt-6">
                <div>
                  <p className="font-literary text-2xl font-bold text-[#9B3B2E]">10+ năm</p>
                  <p className="text-xs text-[#6B635B] sm:text-sm">Kinh nghiệm giảng dạy</p>
                </div>
                <div>
                  <p className="font-literary text-2xl font-bold text-[#2F5D50]">10–15 HS</p>
                  <p className="text-xs text-[#6B635B] sm:text-sm">Sĩ số tối ưu mỗi lớp</p>
                </div>
                <div>
                  <p className="font-literary text-2xl font-bold text-[#1F2421]">92% đạt 8+</p>
                  <p className="text-xs text-[#6B635B] sm:text-sm">Kết quả thi THPT & vào 10</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E4DBCE] bg-white p-6 shadow-sm">
                <div className="flex items-center gap-3 border-b border-[#EFE8DD] pb-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F3ECE1] font-literary text-lg font-bold text-[#9B3B2E]">
                    {teacherInitials || "GV"}
                  </div>
                  <div>
                    <h2 className="font-literary text-lg font-bold text-[#1F2421]">
                      {settings.teacherName}
                    </h2>
                    <p className="text-xs text-[#6B635B]">
                      {settings.teacherTitle}
                    </p>
                  </div>
                </div>

                <ul className="mt-4 space-y-3 text-sm text-[#3A332C]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D50]" />
                    <span>
                      <strong>Không học vẹt văn mẫu:</strong> rèn kỹ năng đọc hiểu văn bản mới và lập dàn ý logic.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D50]" />
                    <span>
                      <strong>Chấm chữa chi tiết từng bài:</strong> chỉ rõ lỗi diễn đạt và cách nâng cấp luận điểm.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D50]" />
                    <span>
                      <strong>Hệ thống ôn tập trực tuyến:</strong> lưu trữ trọn bộ giáo án PDF, video giảng lại và bài trắc nghiệm củng cố.
                    </span>
                  </li>
                </ul>

                <blockquote className="mt-5 rounded-xl bg-[#FAF7F2] p-4 font-literary text-sm italic text-[#544C44] border-l-3 border-[#9B3B2E]">
                  “{settings.teacherQuote}”
                </blockquote>
              </div>
            </div>
          </div>
        </section>

        {/* Phương pháp & Thành tích */}
        <section id="gioi-thieu" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="font-literary text-2xl font-bold text-[#1F2421] sm:text-3xl">
              Điểm nổi bật của lộ trình học tại lớp
            </h2>
            <p className="mt-2 text-sm text-[#6B635B] sm:text-base">
              Kết hợp hài hòa giữa buổi học trực tiếp giàu tương tác và nền tảng tài liệu số gọn nhẹ.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-[#E8E1D5] bg-white p-6">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#9B3B2E]/10 text-[#9B3B2E]">
                <BookMarked className="h-5 w-5" />
              </span>
              <h3 className="font-literary mt-4 text-lg font-bold text-[#1F2421]">
                Giáo án hệ thống theo chuyên đề
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#544C44]">
                Mỗi chuyên đề gồm sơ đồ tư duy, tóm tắt lý thuyết, dẫn chứng lí luận văn học và phiếu bài tập PDF tải trực tiếp từ Google Drive.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E1D5] bg-white p-6">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#2F5D50]/10 text-[#2F5D50]">
                <Award className="h-5 w-5" />
              </span>
              <h3 className="font-literary mt-4 text-lg font-bold text-[#1F2421]">
                Luyện đề & Chấm điểm tức thì
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#544C44]">
                Bài tập trắc nghiệm kiến thức đọc hiểu, biện pháp tu từ, tác giả – tác phẩm có đồng hồ bấm giờ và lời giải chi tiết sau khi nộp.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E1D5] bg-white p-6">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Users className="h-5 w-5" />
              </span>
              <h3 className="font-literary mt-4 text-lg font-bold text-[#1F2421]">
                Theo sát tiến độ từng học sinh
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#544C44]">
                Giáo viên nắm rõ em nào đã/chưa nộp bài, câu hỏi nào lớp còn hay nhầm lẫn để kịp thời củng cố ngay trên buổi học tiếp theo.
              </p>
            </div>
          </div>
        </section>

        {/* Lịch học & Thông báo */}
        <section id="lich-hoc" className="border-y border-[#E8E1D5] bg-[#F5EFE6]/70 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-literary text-2xl font-bold text-[#1F2421] sm:text-3xl">
                  Lịch học & Thông báo lớp học
                </h2>
                <p className="mt-1 text-sm text-[#6B635B]">
                  Cập nhật thời khóa biểu các ca học trong tuần và lịch khai giảng mới nhất.
                </p>
              </div>
              <a
                href="#tu-van"
                className="text-sm font-semibold text-[#9B3B2E] hover:underline"
              >
                Đăng ký giữ chỗ →
              </a>
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B635B]">
                  Các lớp đang tuyển sinh
                </h3>
                {classGroups.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-[#E4DBCE] bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-literary text-lg font-bold text-[#1F2421]">
                        {group.name}
                      </h4>
                      {group.schedule && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5F2] px-3 py-1 text-xs font-semibold text-[#2F5D50]">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {group.schedule}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-[#544C44]">{group.description}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B635B]">
                  Thông báo mới nhất
                </h3>
                {announcements.length === 0 ? (
                  <p className="rounded-2xl border border-[#E4DBCE] bg-white p-5 text-sm text-[#6B635B]">
                    Hiện chưa có thông báo mới.
                  </p>
                ) : (
                  announcements.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E4DBCE] bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {item.isPinned && (
                          <span className="rounded-md bg-[#9B3B2E] px-2 py-0.5 text-[11px] font-semibold text-white">
                            Ghim
                          </span>
                        )}
                        {item.scheduleTag && (
                          <span className="text-xs font-medium text-[#2F5D50]">
                            {item.scheduleTag}
                          </span>
                        )}
                      </div>
                      <h4 className="font-literary mt-1.5 text-base font-bold text-[#1F2421]">
                        {item.title}
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#544C44]">
                        {item.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Bài giảng mẫu công khai */}
        {sampleLessons.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-literary text-2xl font-bold text-[#1F2421] sm:text-3xl">
                  Bài giảng mẫu trải nghiệm
                </h2>
                <p className="mt-1 text-sm text-[#6B635B]">
                  Xem trước phong cách giảng dạy và cách hệ thống hóa kiến thức của lớp.
                </p>
              </div>
              <Link
                href="/tai-lieu-mien-phi"
                className="text-sm font-semibold text-[#9B3B2E] hover:underline"
              >
                Xem toàn bộ kho tài liệu miễn phí →
              </Link>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {sampleLessons.map((lesson) => {
                const embedUrl = getYouTubeEmbedUrl(lesson.youtubeUrl);
                return (
                  <div
                    key={lesson.id}
                    className="overflow-hidden rounded-2xl border border-[#E8E1D5] bg-white shadow-xs"
                  >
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
                      <div className="flex aspect-video items-center justify-center bg-[#F3ECE1] text-[#9B3B2E]">
                        <PlayCircle className="h-12 w-12" />
                      </div>
                    )}
                    <div className="p-5">
                      <span className="text-xs font-semibold text-[#2F5D50]">
                        {lesson.course.title}
                      </span>
                      <h3 className="font-literary mt-1 text-lg font-bold text-[#1F2421]">
                        {lesson.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm text-[#544C44]">
                        {lesson.summaryMarkdown.replace(/[#*>`-]/g, "").slice(0, 140)}...
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Biểu mẫu đăng ký tư vấn */}
        <section id="tu-van" className="border-t border-[#E8E1D5] bg-[#F5EFE6]/60 py-14">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="rounded-3xl border border-[#E4DBCE] bg-white p-6 shadow-sm sm:p-10">
              <div className="max-w-xl">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9B3B2E]">
                  Đăng ký học thử & Tư vấn lộ trình
                </span>
                <h2 className="font-literary mt-2 text-2xl font-bold text-[#1F2421] sm:text-3xl">
                  Để lại thông tin để cô tư vấn lớp học phù hợp
                </h2>
                <p className="mt-2 text-sm text-[#544C44]">
                  Thông tin của phụ huynh và học sinh sẽ được gửi trực tiếp về bảng quản trị của cô giáo và bảo mật hoàn toàn.
                </p>
              </div>
              <div className="mt-6">
                <ConsultationForm />
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
