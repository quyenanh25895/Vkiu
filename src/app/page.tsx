import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ConsultationForm } from "@/components/ConsultationForm";
import { PublicMaterialsGrid } from "@/components/PublicMaterialsGrid";
import { getSiteSettings } from "@/lib/site-settings";
import { getYouTubeEmbedUrl } from "@/lib/utils";
import {
  Award,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  Feather,
  FileText,
  GraduationCap,
  PlayCircle,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [announcements, classGroups, sampleLessons, publicMaterials, settings] =
    await Promise.all([
      prisma.announcement.findMany({
        where: { isPublic: true },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: 4,
      }),
      prisma.classGroup.findMany({
        orderBy: [{ gradeLevel: "desc" }, { classCode: "asc" }],
      }),
      prisma.lesson.findMany({
        where: { isPublic: true },
        include: { course: true },
        orderBy: { order: "asc" },
        take: 2,
      }),
      // Chỉ truy vấn tài liệu isPublic = true để tuyệt đối không lộ driveFileId nội bộ cho khách
      prisma.material.findMany({
        where: { isPublic: true },
        select: {
          id: true,
          title: true,
          category: true,
          description: true,
          driveUrl: true,
          driveFileId: true,
          lesson: { select: { title: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      getSiteSettings(),
    ]);

  const publicMaterialItems = publicMaterials.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    description: item.description,
    driveUrl: item.driveUrl,
    driveFileId: item.driveFileId,
    lessonTitle: item.lesson?.title ?? null,
  }));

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
        {/* CHƯƠNG MỞ ĐẦU — HERO EDITORIAL */}
        <section className="relative overflow-hidden border-b border-[#E5DCCB]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-20">
            <div className="min-w-0 lg:col-span-7">
              <div className="inline-flex max-w-full items-center gap-2 rounded-2xl border border-[#B8925A]/50 bg-[#FFFDF9] px-3.5 py-1.5 text-[11px] font-semibold tracking-wide text-[#8F2D22] shadow-2xs sm:rounded-full sm:px-4 sm:text-xs">
                <Feather className="h-3.5 w-3.5 shrink-0 text-[#B8925A]" />
                <span>KHÔNG GIAN HỌC TẬP NGỮ VĂN • NHÓM NHỎ CHUYÊN SÂU</span>
              </div>

              <h1 className="font-display mt-5 text-3xl font-bold leading-[1.24] tracking-tight text-[#1C1917] sm:text-4xl lg:text-[2.65rem]">
                Học Ngữ văn bằng{" "}
                <span className="italic text-[#8F2D22]">tư duy sâu sắc</span>, cảm thụ
                chân thành và phương pháp rõ ràng
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#57534E] sm:text-lg">
                Nền tảng học tập trực tuyến đồng hành cùng học sinh lớp học thêm của{" "}
                <strong className="font-semibold text-[#1C1917]">{settings.teacherName}</strong>:
                xem lại bài giảng video, tải giáo án tinh tuyển và luyện tập Đọc hiểu – Tự luận – Trắc nghiệm ngay trên máy tính hoặc điện thoại.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/lop-hoc"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#8F2D22] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#732219] transition-colors"
                >
                  <GraduationCap className="h-4 w-4" />
                  Vào khu vực Lớp học
                </Link>
                <a
                  href="#tai-lieu-mien-phi"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-6 py-3 text-sm font-semibold text-[#1C1917] hover:border-[#B8925A] hover:bg-[#F5EFE3] transition-colors"
                >
                  <FileText className="h-4 w-4 text-[#244F44]" />
                  Kho tài liệu miễn phí
                  {publicMaterialItems.length > 0
                    ? ` (${publicMaterialItems.length})`
                    : ""}
                </a>
              </div>

              <div className="mt-10 grid grid-cols-3 divide-x divide-[#DFD4C0] border-y border-[#DFD4C0] py-4 sm:py-5">
                <div className="min-w-0 pr-2 sm:pr-4">
                  <p className="font-display text-base font-bold text-[#8F2D22] sm:text-2xl">
                    10+ năm
                  </p>
                  <p className="mt-1 text-[11px] font-medium leading-snug text-[#57534E] sm:text-sm">
                    Kinh nghiệm giảng dạy
                  </p>
                </div>
                <div className="min-w-0 px-2 sm:px-4">
                  <p className="font-display text-base font-bold text-[#244F44] sm:text-2xl">
                    10–15 HS
                  </p>
                  <p className="mt-1 text-[11px] font-medium leading-snug text-[#57534E] sm:text-sm">
                    Sĩ số tối ưu mỗi ca
                  </p>
                </div>
                <div className="min-w-0 pl-2 sm:pl-4">
                  <p className="font-display text-base font-bold text-[#1C1917] sm:text-2xl">
                    92% đạt 8+
                  </p>
                  <p className="mt-1 text-[11px] font-medium leading-snug text-[#57534E] sm:text-sm">
                    Kết quả THPT & vào 10
                  </p>
                </div>
              </div>
            </div>

            {/* Khung giới thiệu giáo viên kiểu bìa sách cổ điển (Bookplate) */}
            <div className="min-w-0 lg:col-span-5">
              <div className="bookplate-frame rounded-3xl p-5 sm:p-8">
                <div className="flex items-center gap-4 border-b border-[#EAE0CF] pb-5">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#B8925A]/60 bg-[#FAF3E6] font-display text-2xl font-bold text-[#8F2D22]">
                    {teacherInitials || "GV"}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#B8925A]">
                      Giáo viên phụ trách
                    </p>
                    <h2 className="font-display break-words text-2xl font-bold text-[#1C1917]">
                      {settings.teacherName}
                    </h2>
                    <p className="break-words text-xs text-[#57534E]">{settings.teacherTitle}</p>
                  </div>
                </div>

                <ul className="mt-5 space-y-3.5 text-sm leading-relaxed text-[#2F2A25]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]" />
                    <span>
                      <strong className="text-[#1C1917]">Không học vẹt văn mẫu:</strong> rèn
                      năng lực đọc hiểu văn bản mới và lập dàn ý nghị luận chặt chẽ.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]" />
                    <span>
                      <strong className="text-[#1C1917]">Chấm chữa tỉ mỉ từng bài viết:</strong>{" "}
                      nhận xét trực tiếp từng câu, chỉ rõ cách nâng cấp diễn đạt.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]" />
                    <span>
                      <strong className="text-[#1C1917]">Tủ sách & Phòng luyện đề số:</strong>{" "}
                      lưu trọn bộ giáo án PDF, bài giảng video và đề Đọc hiểu – Tự luận.
                    </span>
                  </li>
                </ul>

                <blockquote className="relative mt-6 rounded-2xl border-l-[3px] border-[#8F2D22] bg-[#F6EFE2] px-5 py-4">
                  <span
                    aria-hidden="true"
                    className="font-display absolute -top-2 left-3 text-4xl leading-none text-[#B8925A]/50"
                  >
                    “
                  </span>
                  <p className="font-literary pl-3 text-sm italic leading-relaxed text-[#3A332C]">
                    {settings.teacherQuote}
                  </p>
                </blockquote>
              </div>
            </div>
          </div>
        </section>

        {/* CHƯƠNG I — PHƯƠNG PHÁP GIẢNG DẠY */}
        <section id="gioi-thieu" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <div className="editorial-divider mx-auto max-w-xs text-xs font-semibold uppercase tracking-[0.2em]">
              <span>✦ Chương I ✦</span>
            </div>
            <h2 className="font-display mt-3 text-3xl font-bold text-[#1C1917] sm:text-4xl">
              Điểm nổi bật của lộ trình học tại lớp
            </h2>
            <p className="mt-2.5 text-sm text-[#57534E] sm:text-base">
              Kết hợp hài hòa giữa chiều sâu buổi học trực tiếp và hệ thống tài liệu – luyện đề mạch lạc.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                roman: "I.",
                icon: BookMarked,
                iconCls: "bg-[#8F2D22]/10 text-[#8F2D22]",
                title: "Giáo án hệ thống theo chuyên đề",
                desc: "Mỗi chuyên đề gồm sơ đồ tư duy, tóm tắt lý thuyết, dẫn chứng lí luận văn học và phiếu bài tập PDF xem trước trực tiếp từ Google Drive.",
              },
              {
                roman: "II.",
                icon: Award,
                iconCls: "bg-[#244F44]/10 text-[#244F44]",
                title: "Luyện đề Đọc hiểu & Tự luận chuẩn mực",
                desc: "Học sinh gõ bài trực tiếp có đếm số từ hoặc chụp ảnh bài viết tay; toàn bộ bài làm tự đóng gói thành 1 file PDF để cô chấm chữa chi tiết.",
              },
              {
                roman: "III.",
                icon: Users,
                iconCls: "bg-[#B8925A]/20 text-[#7A5B2A]",
                title: "Kèm sát tiến độ từng học sinh",
                desc: "Theo dõi sát từng lớp (Khối 9, Khối 12), nhận diện nhanh học sinh chưa nộp bài và các dạng câu hỏi lớp còn dễ nhầm lẫn.",
              },
            ].map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.roman}
                  className="editorial-card editorial-card-hover relative min-w-0 rounded-2xl p-6 sm:p-7"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${pillar.iconCls}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-display text-3xl font-bold italic text-[#D3C5AE]">
                      {pillar.roman}
                    </span>
                  </div>
                  <h3 className="font-display mt-5 text-2xl font-bold text-[#1C1917]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                    {pillar.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* CHƯƠNG II — LỊCH HỌC & THÔNG BÁO */}
        <section
          id="lich-hoc"
          className="scroll-mt-20 border-y border-[#E5DCCB] bg-[#F2EAE0]/75 py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8F2D22]">
                  ✦ Chương II — Thời khóa biểu
                </p>
                <h2 className="font-display mt-1.5 text-3xl font-bold text-[#1C1917] sm:text-4xl">
                  Lịch học & Thông báo lớp học
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Cập nhật thời khóa biểu các ca học trong tuần và lịch khai giảng mới nhất.
                </p>
              </div>
              <a
                href="#tu-van"
                className="inline-flex min-h-[42px] items-center text-sm font-semibold text-[#8F2D22] underline-offset-4 hover:underline"
              >
                Đăng ký giữ chỗ học thử →
              </a>
            </div>

            <div className="mt-9 grid gap-8 lg:grid-cols-2">
              <div className="min-w-0 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#57534E]">
                  Các lớp đang tuyển sinh
                </h3>
                {classGroups.map((group) => (
                  <div
                    key={group.id}
                    className="editorial-card rounded-2xl p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {group.classCode && (
                          <span className="shrink-0 rounded-md bg-[#8F2D22] px-2 py-0.5 text-xs font-bold text-white">
                            {group.classCode}
                          </span>
                        )}
                        <h4 className="font-display break-words text-xl font-bold text-[#1C1917]">
                          {group.name}
                        </h4>
                      </div>
                      {group.schedule && (
                        <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#244F44]/20 bg-[#EAF3F0] px-3 py-1 text-xs font-semibold text-[#244F44]">
                          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                          <span className="break-words">{group.schedule}</span>
                        </span>
                      )}
                    </div>
                    {group.description && (
                      <p className="mt-2 break-words text-sm leading-relaxed text-[#57534E]">
                        {group.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="min-w-0 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#57534E]">
                  Thông báo mới nhất
                </h3>
                {announcements.length === 0 ? (
                  <p className="editorial-card rounded-2xl p-5 text-sm text-[#57534E]">
                    Hiện chưa có thông báo mới.
                  </p>
                ) : (
                  announcements.map((item) => (
                    <div
                      key={item.id}
                      className="editorial-card rounded-2xl p-5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {item.isPinned && (
                          <span className="rounded-md bg-[#8F2D22] px-2 py-0.5 text-[11px] font-semibold text-white">
                            Ghim nổi bật
                          </span>
                        )}
                        {item.scheduleTag && (
                          <span className="text-xs font-semibold text-[#244F44]">
                            {item.scheduleTag}
                          </span>
                        )}
                      </div>
                      <h4 className="font-display mt-2 text-xl font-bold text-[#1C1917]">
                        {item.title}
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                        {item.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* CHƯƠNG III — TỦ SÁCH MỞ & TÀI LIỆU MIỄN PHÍ */}
        <section
          id="tai-lieu-mien-phi"
          className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#244F44]">
                ✦ Chương III — Tủ sách mở
              </p>
              <h2 className="font-display mt-1.5 text-3xl font-bold text-[#1C1917] sm:text-4xl">
                Kho tài liệu & Đề thi thử miễn phí
              </h2>
              <p className="mt-1 text-sm text-[#57534E]">
                Mọi người đều có thể xem trước PDF/Slide trực tiếp hoặc tải về miễn phí không cần đăng nhập.
              </p>
            </div>
            <Link
              href="/tai-lieu-mien-phi"
              className="inline-flex min-h-[42px] shrink-0 items-center text-sm font-semibold text-[#8F2D22] underline-offset-4 hover:underline"
            >
              Mở trang kho tài liệu đầy đủ →
            </Link>
          </div>

          <div className="mt-8">
            <PublicMaterialsGrid materials={publicMaterialItems} />
          </div>
        </section>

        {/* CHƯƠNG IV — BÀI GIẢNG MẪU TRẢI NGHIỆM */}
        {sampleLessons.length > 0 && (
          <section className="border-t border-[#E5DCCB] bg-[#F6EFE2]/60 py-16">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#244F44]">
                    ✦ Chương IV — Trải nghiệm
                  </p>
                  <h2 className="font-display mt-1.5 text-3xl font-bold text-[#1C1917] sm:text-4xl">
                    Bài giảng mẫu trải nghiệm
                  </h2>
                  <p className="mt-1 text-sm text-[#57534E]">
                    Xem trước phong cách giảng dạy và cách hệ thống hóa kiến thức của lớp.
                  </p>
                </div>
                <a
                  href="#tu-van"
                  className="inline-flex min-h-[42px] items-center text-sm font-semibold text-[#8F2D22] underline-offset-4 hover:underline"
                >
                  Đăng ký học thử cùng cô →
                </a>
              </div>

              <div className="mt-9 grid gap-6 md:grid-cols-2">
                {sampleLessons.map((lesson) => {
                  const embedUrl = getYouTubeEmbedUrl(lesson.youtubeUrl);
                  return (
                    <article
                      key={lesson.id}
                      className="editorial-card editorial-card-hover overflow-hidden rounded-2xl"
                    >
                      {embedUrl ? (
                        <div className="aspect-video w-full bg-[#1C1917]">
                          <iframe
                            src={embedUrl}
                            title={lesson.title}
                            className="h-full w-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : (
                        <div className="flex aspect-video items-center justify-center bg-[#F1E9DA] text-[#8F2D22]">
                          <PlayCircle className="h-12 w-12" />
                        </div>
                      )}
                      <div className="p-6">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[#244F44]">
                          {lesson.course.title}
                        </span>
                        <h3 className="font-display mt-1.5 text-2xl font-bold text-[#1C1917]">
                          {lesson.title}
                        </h3>
                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#57534E]">
                          {lesson.summaryMarkdown.replace(/[#*>`-]/g, "").slice(0, 140)}...
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* CHƯƠNG V — THƯ ĐĂNG KÝ TƯ VẤN */}
        <section
          id="tu-van"
          className="scroll-mt-20 border-t border-[#E5DCCB] bg-[#F2EAE0]/65 py-16"
        >
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="bookplate-frame rounded-3xl p-5 sm:p-11">
              <div className="max-w-xl">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#8F2D22]">
                  ✦ Đăng ký học thử & Tư vấn lộ trình
                </span>
                <h2 className="font-display mt-2 text-3xl font-bold text-[#1C1917] sm:text-4xl">
                  Để lại thông tin để cô tư vấn lớp học phù hợp
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                  Thông tin của phụ huynh và học sinh được gửi trực tiếp về bảng quản trị của giáo viên và bảo mật tuyệt đối.
                </p>
              </div>
              <div className="mt-7">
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
