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
        <div className="rounded-3xl border border-[#E8E1D5] bg-white p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5F2] px-3 py-1 text-xs font-semibold text-[#2F5D50]">
                <FolderOpen className="h-3.5 w-3.5" />
                Kho tài liệu công khai miễn phí
              </span>
              <h1 className="font-literary mt-3 text-2xl font-bold text-[#1F2421] sm:text-3xl">
                Đề thi thử & Chuyên đề Ngữ văn miễn phí
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#544C44]">
                Xem trước trực tiếp PDF/Slide hoặc tải về từ kho Google Drive công khai của lớp.
              </p>
            </div>
            <Link
              href="/dang-nhap"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#D4C8B8] bg-[#FAF7F2] px-4 py-2.5 text-sm font-semibold text-[#2C2824] hover:bg-[#F3ECE1] transition-colors"
            >
              <Lock className="h-4 w-4 text-[#9B3B2E]" />
              Học sinh lớp? Đăng nhập ngay
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#EFE8DD] pt-5">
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
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    isActive
                      ? "bg-[#9B3B2E] text-white"
                      : "bg-[#F3ECE1] text-[#4A433C] hover:bg-[#E8DEC9]"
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
            <div className="col-span-full rounded-2xl border border-[#E8E1D5] bg-white p-10 text-center text-sm text-[#6B635B]">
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
