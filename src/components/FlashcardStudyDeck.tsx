"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import type { PairDeckItem } from "@/lib/game-deck";

interface FlashcardStudyDeckProps {
  deckId: string;
  title: string;
  targetGrade: string;
  description: string;
  isPublic: boolean;
  items: PairDeckItem[];
}

export function FlashcardStudyDeck({
  deckId,
  title,
  targetGrade,
  description,
  isPublic,
  items,
}: FlashcardStudyDeckProps) {
  const storageKey = `quizznv_flashcards_known_v1_${deckId}`;

  const [knownIds, setKnownIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [orderedIds, setOrderedIds] = useState<string[]>(() =>
    items.map((item) => item.id)
  );
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [swapSides, setSwapSides] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Đọc tiến độ "Đã thuộc" từ localStorage sau khi mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const validIds = new Set(items.map((i) => i.id));
          setKnownIds(
            parsed.filter(
              (id): id is string => typeof id === "string" && validIds.has(id)
            )
          );
        } else {
          setKnownIds([]);
        }
      } else {
        setKnownIds([]);
      }
    } catch {
      setKnownIds([]);
    } finally {
      setHydrated(true);
    }
  }, [items, storageKey]);

  // Lưu tiến độ mỗi khi knownIds đổi
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(knownIds));
    } catch {
      // ignore storage quota errors
    }
  }, [hydrated, knownIds, storageKey]);

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  const knownSet = useMemo(() => new Set(knownIds), [knownIds]);

  const activeDeck = useMemo(() => {
    const list = orderedIds
      .map((id) => itemMap.get(id))
      .filter((item): item is PairDeckItem => Boolean(item));
    return onlyUnknown ? list.filter((item) => !knownSet.has(item.id)) : list;
  }, [itemMap, knownSet, onlyUnknown, orderedIds]);

  const safeIndex =
    activeDeck.length > 0 ? Math.min(currentIndex, activeDeck.length - 1) : 0;
  const currentCard = activeDeck[safeIndex] ?? null;

  const goPrev = useCallback(() => {
    if (activeDeck.length <= 1) return;
    setFlipped(false);
    setCurrentIndex(safeIndex <= 0 ? activeDeck.length - 1 : safeIndex - 1);
  }, [activeDeck.length, safeIndex]);

  const goNext = useCallback(() => {
    if (activeDeck.length <= 1) return;
    setFlipped(false);
    setCurrentIndex(safeIndex + 1 >= activeDeck.length ? 0 : safeIndex + 1);
  }, [activeDeck.length, safeIndex]);

  const markKnown = useCallback(
    (isKnown: boolean) => {
      if (!currentCard) return;
      setKnownIds((prev) => {
        const has = prev.includes(currentCard.id);
        if (isKnown && !has) return [...prev, currentCard.id];
        if (!isKnown && has) return prev.filter((id) => id !== currentCard.id);
        return prev;
      });
      setFlipped(false);
      // Nếu đang lọc "Chưa thuộc" và vừa đánh dấu thuộc -> activeDeck giảm 1 phần tử, kẹp index tránh vượt cuối
      if (onlyUnknown && isKnown) {
        setCurrentIndex(Math.min(safeIndex, Math.max(0, activeDeck.length - 2)));
      } else if (activeDeck.length > 0) {
        setCurrentIndex((safeIndex + 1) % activeDeck.length);
      }
    },
    [activeDeck.length, currentCard, onlyUnknown, safeIndex]
  );

  // Phím tắt học nhanh trên máy tính: Space/Enter lật, ←/→ chuyển thẻ, 1 ôn lại, 2 đã thuộc
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.code === "Space" || e.key === "Enter") {
        if (!target || target.tagName !== "BUTTON") {
          e.preventDefault();
          setFlipped((f) => !f);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "1") {
        e.preventDefault();
        markKnown(false);
      } else if (e.key === "2") {
        e.preventDefault();
        markKnown(true);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, markKnown]);

  function handleShuffle() {
    setOrderedIds((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    });
    setCurrentIndex(0);
    setFlipped(false);
  }

  function handleResetProgress() {
    setKnownIds([]);
    setOnlyUnknown(false);
    setCurrentIndex(0);
    setFlipped(false);
  }

  const knownCount = knownIds.length;
  const unknownCount = Math.max(0, items.length - knownCount);
  const progressPct =
    items.length > 0 ? Math.round((knownCount / items.length) * 100) : 0;

  const frontContent = currentCard
    ? swapSides
      ? currentCard.back
      : currentCard.front
    : "";
  const backContent = currentCard
    ? swapSides
      ? currentCard.front
      : currentCard.back
    : "";

  return (
    <div className="space-y-6">
      {/* Đầu trang bộ thẻ */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/choi"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F2D22] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại Trung tâm Game &amp; Flashcards</span>
          </Link>

          {!isPublic && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              Chế độ xem trước giáo viên (Nội bộ)
            </span>
          )}
        </div>

        <div className="editorial-card rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF5F2] px-2.5 py-0.5 font-bold text-[#244F44]">
              <BookOpen className="h-3.5 w-3.5" />
              {items.length} thẻ ghi nhớ
            </span>
            {targetGrade && (
              <span className="rounded-full bg-[#FAF5EA] px-2.5 py-0.5 font-bold text-[#8F2D22]">
                Ngữ văn Lớp {targetGrade}
              </span>
            )}
          </div>
          <h1 className="font-display mt-2 text-2xl font-bold text-[#1C1917] sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1 text-sm text-[#57534E]">{description}</p>
          )}

          {/* Thanh tiến độ thuộc bài */}
          <div className="mt-4">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="text-[#244F44]">
                Đã thuộc: {knownCount}/{items.length} thẻ ({progressPct}%)
              </span>
              <span className="text-[#57534E]">
                Còn cần ôn: {unknownCount} thẻ
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
              <div
                className="h-full rounded-full bg-[#244F44] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Bộ nút điều khiển lọc & xáo */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOnlyUnknown(false);
                setCurrentIndex(0);
                setFlipped(false);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                !onlyUnknown
                  ? "bg-[#8F2D22] text-white"
                  : "border border-[#D8CCB8] bg-[#FAF6EE] text-[#4A433C] hover:border-[#8F2D22]/40"
              }`}
            >
              Tất cả ({items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setOnlyUnknown(true);
                setCurrentIndex(0);
                setFlipped(false);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                onlyUnknown
                  ? "bg-[#244F44] text-white"
                  : "border border-[#D8CCB8] bg-[#FAF6EE] text-[#4A433C] hover:border-[#244F44]/40"
              }`}
            >
              Chỉ ôn thẻ chưa thuộc ({unknownCount})
            </button>
            <button
              type="button"
              onClick={handleShuffle}
              className="inline-flex items-center gap-1 rounded-full border border-[#D8CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Xáo thẻ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSwapSides((s) => !s);
                setFlipped(false);
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                swapSides
                  ? "border-[#B8925A] bg-[#FAF5EA] text-[#8F2D22]"
                  : "border-[#D8CCB8] bg-white text-[#3A332C] hover:bg-[#FAF6EE]"
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>{swapSides ? "Đang đảo mặt" : "Đảo mặt"}</span>
            </button>
            {knownCount > 0 && (
              <button
                type="button"
                onClick={handleResetProgress}
                className="inline-flex items-center gap-1 rounded-full border border-[#D8CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#57534E] hover:text-[#8F2D22]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Ôn lại từ đầu</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Khu vực thẻ lật 2 mặt */}
      {!currentCard ? (
        <div className="editorial-card rounded-3xl p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF5F2] text-[#244F44]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h2 className="font-display mt-3 text-2xl font-bold text-[#1C1917]">
            Tuyệt vời! Em đã thuộc hết {items.length} thẻ!
          </h2>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Em có thể xem lại toàn bộ danh sách bên dưới hoặc bấm ôn lại từ đầu để khắc sâu kiến thức trước giờ kiểm tra.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setOnlyUnknown(false);
                setCurrentIndex(0);
                setFlipped(false);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#244F44] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B3D34]"
            >
              Xem lại tất cả thẻ
            </button>
            <button
              type="button"
              onClick={handleResetProgress}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-white px-4 py-2 text-sm font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
            >
              <RotateCcw className="h-4 w-4" />
              Đặt lại tiến độ
            </button>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-4">
          {/* Thẻ lật 3D */}
          <div className="flashcard-scene">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              aria-pressed={flipped}
              aria-label={
                flipped
                  ? "Mặt sau thẻ ghi nhớ — bấm để lật lại mặt trước"
                  : "Mặt trước thẻ ghi nhớ — bấm để xem đáp án"
              }
              className={`flashcard-inner relative min-h-[270px] w-full cursor-pointer text-left sm:min-h-[310px] ${
                flipped ? "is-flipped" : ""
              }`}
            >
              {/* Mặt trước */}
              <div className="flashcard-face flashcard-front flex min-h-[270px] w-full min-w-0 flex-col justify-between rounded-3xl border-2 border-[#D8CCB8] bg-[#FFFDF9] p-5 shadow-sm sm:min-h-[310px] sm:p-8">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[#FAF5EA] px-3 py-1 font-bold text-[#8F2D22]">
                    {swapSides ? "Mặt sau (Gợi nhớ)" : "Mặt trước"}
                  </span>
                  <div className="flex items-center gap-2">
                    {knownSet.has(currentCard.id) && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" /> Đã thuộc
                      </span>
                    )}
                    <span className="font-mono font-bold text-[#57534E] tabular-nums">
                      {safeIndex + 1} / {activeDeck.length}
                    </span>
                  </div>
                </div>

                <div className="my-auto py-6 text-center">
                  <p className="font-display break-words text-2xl font-bold leading-snug text-[#1C1917] sm:text-3xl">
                    {frontContent}
                  </p>
                </div>

                <p className="text-center text-xs font-medium text-[#78716C]">
                  Chạm vào thẻ (hoặc bấm phím Space) để lật xem đáp án
                </p>
              </div>

              {/* Mặt sau */}
              <div className="flashcard-face flashcard-back flex min-h-[270px] w-full min-w-0 flex-col justify-between rounded-3xl border-2 border-[#244F44]/40 bg-gradient-to-br from-[#EDF5F2] to-[#FFFDF9] p-5 shadow-sm sm:min-h-[310px] sm:p-8">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[#244F44] px-3 py-1 font-bold text-white">
                    {swapSides ? "Mặt trước (Đáp án)" : "Đáp án / Mặt sau"}
                  </span>
                  <span className="font-mono font-bold text-[#244F44] tabular-nums">
                    {safeIndex + 1} / {activeDeck.length}
                  </span>
                </div>

                <div className="my-auto space-y-3 py-5 text-center">
                  <p className="font-display break-words text-2xl font-bold leading-snug text-[#244F44] sm:text-3xl">
                    {backContent}
                  </p>
                  {currentCard.note && (
                    <div className="mx-auto max-w-lg rounded-2xl border border-[#244F44]/20 bg-white/85 px-4 py-3 text-left text-xs leading-relaxed text-[#3A332C] sm:text-sm">
                      <strong className="text-[#8F2D22]">Ghi chú ôn thi:</strong>{" "}
                      {currentCard.note}
                    </div>
                  )}
                </div>

                <p className="text-center text-xs font-medium text-[#57534E]">
                  Chạm thẻ để lật lại • Chọn &quot;Cần ôn lại&quot; hoặc &quot;Đã thuộc&quot; bên dưới
                </p>
              </div>
            </button>
          </div>

          {/* Hàng nút đánh dấu + điều hướng */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => markKnown(false)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-bold text-amber-900 transition-colors hover:bg-amber-100"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>Cần ôn lại</span>
            </button>
            <button
              type="button"
              onClick={() => markKnown(true)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#244F44] px-3 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#1B3D34]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Đã thuộc</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={activeDeck.length <= 1}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Thẻ trước</span>
            </button>

            <span className="hidden text-[11px] text-[#78716C] sm:inline">
              Phím tắt: Space lật • ←/→ chuyển • 1 Ôn lại • 2 Đã thuộc
            </span>

            <button
              type="button"
              onClick={goNext}
              disabled={activeDeck.length <= 1}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE] disabled:opacity-40"
            >
              <span>Thẻ tiếp</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bảng tra cứu nhanh toàn bộ thẻ trong bộ */}
      <details className="editorial-card rounded-3xl p-5 sm:p-6">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-[#1C1917]">
          <span>Xem nhanh toàn bộ {items.length} thẻ trong bộ này</span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8F2D22]">
            Mở danh sách <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </summary>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {items.map((item, idx) => {
            const isKnown = knownSet.has(item.id);
            return (
              <div
                key={item.id}
                className={`min-w-0 rounded-2xl border p-3.5 text-xs ${
                  isKnown
                    ? "border-[#244F44]/30 bg-[#EDF5F2]/60"
                    : "border-[#E5DCCB] bg-[#FAF6EE]/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 break-words font-bold text-[#8F2D22]">
                    {idx + 1}. {item.front}
                  </p>
                  {isKnown && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#244F44]" />
                  )}
                </div>
                <p className="mt-1 break-words font-semibold text-[#244F44]">
                  → {item.back}
                </p>
                {item.note && (
                  <p className="mt-1 break-words text-[#57534E]">{item.note}</p>
                )}
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}
