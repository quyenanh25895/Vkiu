"use client";

import { useState } from "react";
import { MaterialCard } from "@/components/MaterialCard";

export interface PublicMaterialItem {
  id: string;
  title: string;
  category: string;
  description: string | null;
  driveUrl: string;
  driveFileId: string | null;
  lessonTitle: string | null;
}

const CATEGORIES = [
  { key: "ALL", label: "Tất cả tài liệu" },
  { key: "MOCK_EXAM", label: "Đề thi thử" },
  { key: "LESSON_PLAN", label: "Giáo án / Lý thuyết" },
  { key: "WORKSHEET", label: "Phiếu bài tập" },
  { key: "ANSWER_KEY", label: "Đáp án & Hướng dẫn" },
] as const;

const INITIAL_LIMIT = 6;

export function PublicMaterialsGrid({
  materials,
}: {
  materials: PublicMaterialItem[];
}) {
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [showAll, setShowAll] = useState(false);

  const filtered =
    activeCategory === "ALL"
      ? materials
      : materials.filter((item) => item.category === activeCategory);

  const visibleItems = showAll ? filtered : filtered.slice(0, INITIAL_LIMIT);
  const remainingCount = filtered.length - visibleItems.length;

  return (
    <div>
      <div
        role="group"
        aria-label="Lọc danh mục tài liệu miễn phí"
        className="flex flex-wrap gap-2"
      >
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.key;
          const count =
            cat.key === "ALL"
              ? materials.length
              : materials.filter((m) => m.category === cat.key).length;

          return (
            <button
              key={cat.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                setActiveCategory(cat.key);
                setShowAll(false);
              }}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                isActive
                  ? "bg-[#8F2D22] text-[#FFFDF9] shadow-xs"
                  : "border border-[#E5DCCB] bg-[#FFFDF9] text-[#44403C] hover:border-[#D3C5AE] hover:bg-[#EFE6D5]"
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none ${
                  isActive
                    ? "bg-white/20 text-[#FFFDF9]"
                    : "bg-[#F1E9DA] text-[#57534E]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleItems.length === 0 ? (
          <div className="editorial-card col-span-full rounded-2xl p-10 text-center text-sm text-[#57534E]">
            Chưa có tài liệu công khai nào thuộc danh mục này.
          </div>
        ) : (
          visibleItems.map((item) => (
            <MaterialCard
              key={item.id}
              title={item.title}
              category={item.category}
              description={item.description}
              driveUrl={item.driveUrl}
              driveFileId={item.driveFileId}
              lessonTitle={item.lessonTitle}
            />
          ))
        )}
      </div>

      {filtered.length > INITIAL_LIMIT && (
        <div className="mt-7 text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-6 py-2.5 text-sm font-semibold text-[#1C1917] transition-colors hover:border-[#B8925A] hover:bg-[#F5EFE3]"
          >
            {showAll
              ? "Thu gọn danh sách"
              : `Xem thêm ${remainingCount} tài liệu khác`}
          </button>
        </div>
      )}
    </div>
  );
}
