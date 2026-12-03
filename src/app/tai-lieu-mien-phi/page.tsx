import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MaterialCard } from "@/components/MaterialCard";
import { FolderOpen, Lock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function FreeMaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ loai?: string }>;
}) {
  const { loai } = await searchParams;
  const activeCategory = loai || "ALL";

  // Chỉ truy vấn tài liệu isPublic = true để tuyệt đối không lộ driveFileId nội bộ cho khách
  const materials = await prisma.material.findMany({
    where: {
      isPublic: true,
      ...(activeCategory !== "ALL" ? { category: activeCategory } : {}),
    },
    include: { lesson: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
  });

  const categories = [
    { key: "ALL", label: "Tất cả tài liệu" },
    { key: "MOCK_EXAM", label: "Đề thi thử" },
    { key: "LESSON_PLAN", label: "Giáo án / Lý thuyết" },
    { key: "WORKSHEET", label: "Phiếu bài tập" },
    { key: "ANSWER_KEY", label: "Đáp án & Hướng dẫn" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div className="bookplate-frame rounded-3xl p-6 sm:p-9">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#244F44]/20 bg-[#EAF2EF] px-3.5 py-1 text-xs font-semibold tracking-wide text-[#244F44]">
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Tủ sách mở — Tài liệu công khai
              </span>
              <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#1C1917] sm:text-4xl">
                Đề thi thử & Chuyên đề Ngữ văn miễn phí
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#57534E]">
                Xem trước trực tiếp PDF/Slide hoặc tải về từ kho Google Drive công khai của lớp.
              </p>
            </div>
            <Link
              href="/dang-nhap"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D3C5AE] bg-[#F7F1E5] px-4 py-2.5 text-sm font-semibold text-[#1C1917] transition-colors hover:border-[#B8925A] hover:bg-[#EFE6D5]"
            >
              <Lock className="h-4 w-4 text-[#8F2D22]" aria-hidden="true" />
              Học sinh lớp? Đăng nhập ngay
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#E5DCCB] pt-5">
            {categories.map((cat) => {
              const isActive = activeCategory === cat.key;
              return (
                <Link
                  key={cat.key}
                  href={
                    cat.key === "ALL"
                      ? "/tai-lieu-mien-phi"
                      : `/tai-lieu-mien-phi?loai=${cat.key}`
                  }
                  className={`inline-flex min-h-[40px] items-center rounded-full px-4 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    isActive
                      ? "bg-[#8F2D22] text-[#FFFDF9] shadow-xs"
                      : "border border-[#E5DCCB] bg-[#F7F1E5] text-[#44403C] hover:border-[#D3C5AE] hover:bg-[#EFE6D5]"
                  }`}
                >
                  {cat.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {materials.length === 0 ? (
            <div className="editorial-card col-span-full rounded-2xl p-10 text-center text-sm text-[#57534E]">
              Chưa có tài liệu nào thuộc danh mục này.
            </div>
          ) : (
            materials.map((item) => (
              <MaterialCard
                key={item.id}
                title={item.title}
                category={item.category}
                description={item.description}
                driveUrl={item.driveUrl}
                driveFileId={item.driveFileId}
                lessonTitle={item.lesson?.title}
              />
            ))
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
