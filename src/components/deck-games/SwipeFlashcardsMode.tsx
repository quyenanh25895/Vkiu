"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  RotateCcw,
  Shuffle,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { PairDeckItem } from "@/lib/game-deck";
import {
  canSpeakVietnamese,
  playDeckSfx,
  shuffleList,
  speakVietnamese,
  stopVietnameseSpeech,
} from "@/lib/deck-study";

interface SwipeFlashcardsModeProps {
  items: PairDeckItem[];
  knownIds: string[];
  soundOn: boolean;
  onMarkItem: (itemId: string, isKnown: boolean, xpDelta: number) => void;
  onResetKnownCards: () => void;
  onCelebrate: () => void;
}

const SWIPE_THRESHOLD_PX = 78;

export function SwipeFlashcardsMode({
  items,
  knownIds,
  soundOn,
  onMarkItem,
  onResetKnownCards,
  onCelebrate,
}: SwipeFlashcardsModeProps) {
  const [orderedIds, setOrderedIds] = useState<string[]>(() =>
    items.map((item) => item.id)
  );
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [swapSides, setSwapSides] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionCombo, setSessionCombo] = useState(0);
  const [ttsReady, setTtsReady] = useState(false);

  // State kéo quẹt cảm ứng kiểu Tinder
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragXRef = useRef(0);
  const dragStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(
    null
  );
  const wasSwipeRef = useRef(false);

  useEffect(() => {
    setTtsReady(canSpeakVietnamese());
    return () => {
      stopVietnameseSpeech();
    };
  }, []);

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
    stopVietnameseSpeech();
    setFlipped(false);
    dragXRef.current = 0;
    setDragX(0);
    setCurrentIndex(safeIndex <= 0 ? activeDeck.length - 1 : safeIndex - 1);
  }, [activeDeck.length, safeIndex]);

  const goNext = useCallback(() => {
    if (activeDeck.length <= 1) return;
    stopVietnameseSpeech();
    setFlipped(false);
    dragXRef.current = 0;
    setDragX(0);
    setCurrentIndex(safeIndex + 1 >= activeDeck.length ? 0 : safeIndex + 1);
  }, [activeDeck.length, safeIndex]);

  const markCard = useCallback(
    (isKnown: boolean) => {
      if (!currentCard) return;
      stopVietnameseSpeech();
      const wasAlreadyKnown = knownSet.has(currentCard.id);
      const nextCombo = isKnown ? sessionCombo + 1 : 0;
      setSessionCombo(nextCombo);

      if (isKnown) {
        const xpGain = wasAlreadyKnown ? 5 : 15;
        onMarkItem(currentCard.id, true, xpGain);
        const willCompleteAll =
          !wasAlreadyKnown && knownIds.length + 1 >= items.length;
        if (willCompleteAll) {
          playDeckSfx("victory", soundOn);
          onCelebrate();
        } else if (nextCombo >= 3) {
          playDeckSfx("combo", soundOn);
        } else {
          playDeckSfx("correct", soundOn);
        }
      } else {
        onMarkItem(currentCard.id, false, 0);
        playDeckSfx("wrong", soundOn);
      }

      setFlipped(false);
      dragXRef.current = 0;
      setDragX(0);

      if (onlyUnknown && isKnown) {
        setCurrentIndex(Math.min(safeIndex, Math.max(0, activeDeck.length - 2)));
      } else if (activeDeck.length > 0) {
        setCurrentIndex((safeIndex + 1) % activeDeck.length);
      }
    },
    [
      activeDeck.length,
      currentCard,
      items.length,
      knownIds.length,
      knownSet,
      onCelebrate,
      onMarkItem,
      onlyUnknown,
      safeIndex,
      sessionCombo,
      soundOn,
    ]
  );

  // Phím tắt máy tính: Space/Enter lật, ←/→ chuyển thẻ, 1 Ôn lại, 2 Đã thuộc
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space" || e.key === "Enter") {
        // Không nuốt phím khi đang focus vào link, nút bấm, summary hoặc thẻ (thẻ tự xử lý onKeyDown)
        const isInteractiveTarget = Boolean(
          target?.closest("a, button, summary, [role='button'], [role='tab']")
        );
        if (!isInteractiveTarget) {
          e.preventDefault();
          playDeckSfx("flip", soundOn);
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
        markCard(false);
      } else if (e.key === "2") {
        e.preventDefault();
        markCard(true);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, markCard, soundOn]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("[data-no-swipe='true']")) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    wasSwipeRef.current = false;
    dragXRef.current = 0;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    if (!start || e.pointerId !== start.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    // Chỉ kích hoạt kéo ngang khi chuyển động ngang rõ hơn dọc
    if (!wasSwipeRef.current && Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
      try {
        e.currentTarget.releasePointerCapture(start.pointerId);
      } catch {
        // ignore
      }
      dragStartRef.current = null;
      wasSwipeRef.current = false;
      dragXRef.current = 0;
      setIsDragging(false);
      setDragX(0);
      return;
    }
    if (Math.abs(dx) > 10) {
      wasSwipeRef.current = true;
    }
    const clamped = Math.max(-180, Math.min(180, dx));
    dragXRef.current = clamped;
    setDragX(clamped);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    if (!start || e.pointerId !== start.pointerId) return;
    dragStartRef.current = null;
    setIsDragging(false);

    const finalX = dragXRef.current;
    if (finalX >= SWIPE_THRESHOLD_PX) {
      markCard(true);
    } else if (finalX <= -SWIPE_THRESHOLD_PX) {
      markCard(false);
    } else {
      dragXRef.current = 0;
      setDragX(0);
    }
  }

  function handlePointerCancel(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStartRef.current;
    if (!start || e.pointerId !== start.pointerId) return;
    dragStartRef.current = null;
    wasSwipeRef.current = false;
    dragXRef.current = 0;
    setIsDragging(false);
    setDragX(0);
  }

  function handleCardClick(e: React.MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("[data-no-swipe='true']")) return;
    if (wasSwipeRef.current) {
      wasSwipeRef.current = false;
      return;
    }
    playDeckSfx("flip", soundOn);
    setFlipped((f) => !f);
  }

  const unknownCount = Math.max(0, items.length - knownIds.length);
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

  const swipeDir =
    dragX > 32 ? "right" : dragX < -32 ? "left" : null;
  const swipeTiltDeg = dragX * 0.05;

  return (
    <div className="space-y-4">
      {/* Thanh công cụ lọc & xáo thẻ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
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
            Chưa thuộc ({unknownCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setOrderedIds((prev) => shuffleList(prev));
              setCurrentIndex(0);
              setFlipped(false);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-[#D8CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Xáo</span>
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
        </div>

        {sessionCombo >= 2 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
            <Flame className="h-3.5 w-3.5 text-[#8F2D22]" />
            Chuỗi thuộc x{sessionCombo}
          </span>
        )}
      </div>

      {/* Khu vực thẻ quẹt 3D */}
      {!currentCard ? (
        <div className="editorial-card rounded-3xl p-7 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF5F2] text-[#244F44]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h3 className="font-display mt-3 text-2xl font-bold text-[#1C1917]">
            Xuất sắc! Em đã thuộc toàn bộ {items.length} thẻ!
          </h3>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Hãy thử sức ngay với <strong>Sinh tồn 3 Tim</strong>, <strong>Ghép đôi Kỷ lục</strong> hoặc <strong>Đúng/Sai 45s</strong> ở thanh chế độ phía trên để lập kỷ lục nhé!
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
              onClick={onResetKnownCards}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-white px-4 py-2 text-sm font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
            >
              <RotateCcw className="h-4 w-4" />
              Học lại bộ thẻ (giữ kỷ lục)
            </button>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-4">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onClick={handleCardClick}
            role="button"
            tabIndex={0}
            aria-pressed={flipped}
            aria-label={
              flipped
                ? "Mặt sau thẻ — chạm để lật, kéo phải để đánh dấu đã thuộc, kéo trái để ôn lại"
                : "Mặt trước thẻ — chạm để xem đáp án, kéo phải để đánh dấu đã thuộc, kéo trái để ôn lại"
            }
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget || e.repeat) return;
              if (e.key === "Enter" || e.code === "Space") {
                e.preventDefault();
                e.stopPropagation();
                playDeckSfx("flip", soundOn);
                setFlipped((f) => !f);
              }
            }}
            style={{
              transform: `translate3d(${dragX}px, 0, 0) rotate(${swipeTiltDeg}deg)`,
              transition: isDragging
                ? "none"
                : "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
              touchAction: "pan-y",
            }}
            className="flashcard-scene relative select-none cursor-grab active:cursor-grabbing"
          >
            {/* Dấu đóng mộc khi đang quẹt */}
            {swipeDir === "right" && (
              <div className="pointer-events-none absolute top-5 left-5 z-20 -rotate-12 rounded-xl border-2 border-[#244F44] bg-[#EDF5F2]/95 px-3 py-1 text-xs font-extrabold tracking-wider text-[#244F44] shadow-sm">
                ĐÃ THUỘC ✓
              </div>
            )}
            {swipeDir === "left" && (
              <div className="pointer-events-none absolute top-5 right-5 z-20 rotate-12 rounded-xl border-2 border-amber-700 bg-amber-50/95 px-3 py-1 text-xs font-extrabold tracking-wider text-amber-900 shadow-sm">
                ÔN LẠI ↺
              </div>
            )}

            <div
              className={`flashcard-inner relative min-h-[275px] w-full text-left sm:min-h-[315px] ${
                flipped ? "is-flipped" : ""
              }`}
            >
              {/* Mặt trước */}
              <div
                aria-hidden={flipped}
                className={`flashcard-face flashcard-front flex min-h-[275px] w-full min-w-0 flex-col justify-between rounded-3xl border-2 border-[#D8CCB8] bg-[#FFFDF9] p-5 shadow-sm sm:min-h-[315px] sm:p-8 ${
                  flipped ? "pointer-events-none" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[#FAF5EA] px-3 py-1 font-bold text-[#8F2D22]">
                    {swapSides ? "Mặt sau (Gợi nhớ)" : "Mặt trước"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ttsReady && (
                      <button
                        type="button"
                        data-no-swipe="true"
                        tabIndex={flipped ? -1 : 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          speakVietnamese(frontContent);
                        }}
                        title="Đọc to bằng giọng tiếng Việt"
                        aria-label="Đọc mặt trước"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8CCB8] bg-[#FAF6EE] text-[#4A433C] hover:border-[#8F2D22] hover:text-[#8F2D22]"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    )}
                    {knownSet.has(currentCard.id) && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" /> Đã thuộc
                      </span>
                    )}
                    <span className="font-mono font-bold text-[#57534E] tabular-nums">
                      {safeIndex + 1}/{activeDeck.length}
                    </span>
                  </div>
                </div>

                <div className="my-auto py-6 text-center">
                  <p className="font-display break-words text-2xl font-bold leading-snug text-[#1C1917] sm:text-3xl">
                    {frontContent}
                  </p>
                </div>

                <p className="text-center text-xs font-medium text-[#78716C]">
                  Chạm để lật • Quẹt phải <strong>Đã thuộc</strong> / Quẹt trái <strong>Ôn lại</strong>
                </p>
              </div>

              {/* Mặt sau */}
              <div
                aria-hidden={!flipped}
                className={`flashcard-face flashcard-back flex min-h-[275px] w-full min-w-0 flex-col justify-between rounded-3xl border-2 border-[#244F44]/40 bg-gradient-to-br from-[#EDF5F2] to-[#FFFDF9] p-5 shadow-sm sm:min-h-[315px] sm:p-8 ${
                  !flipped ? "pointer-events-none" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[#244F44] px-3 py-1 font-bold text-white">
                    {swapSides ? "Mặt trước (Đáp án)" : "Đáp án / Mặt sau"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {ttsReady && (
                      <button
                        type="button"
                        data-no-swipe="true"
                        tabIndex={flipped ? 0 : -1}
                        onClick={(e) => {
                          e.stopPropagation();
                          speakVietnamese(
                            currentCard.note
                              ? `${backContent}. ${currentCard.note}`
                              : backContent
                          );
                        }}
                        title="Đọc to đáp án & ghi chú"
                        aria-label="Đọc mặt sau"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#244F44]/30 bg-white text-[#244F44] hover:bg-[#244F44] hover:text-white"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    )}
                    <span className="font-mono font-bold text-[#244F44] tabular-nums">
                      {safeIndex + 1}/{activeDeck.length}
                    </span>
                  </div>
                </div>

                <div className="my-auto space-y-3 py-5 text-center">
                  <p className="font-display break-words text-2xl font-bold leading-snug text-[#244F44] sm:text-3xl">
                    {backContent}
                  </p>
                  {currentCard.note && (
                    <div className="mx-auto max-w-lg rounded-2xl border border-[#244F44]/20 bg-white/90 px-4 py-3 text-left text-xs leading-relaxed text-[#3A332C] sm:text-sm">
                      <strong className="text-[#8F2D22]">Ghi chú ôn thi:</strong>{" "}
                      {currentCard.note}
                    </div>
                  )}
                </div>

                <p className="text-center text-xs font-medium text-[#57534E]">
                  Quẹt phải để đánh dấu <strong>Đã thuộc (+15 XP)</strong> hoặc bấm nút bên dưới
                </p>
              </div>
            </div>
          </div>

          {/* Nút đánh dấu lớn dễ bấm bằng 1 ngón cái */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => markCard(false)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-bold text-amber-900 transition-colors hover:bg-amber-100"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>Cần ôn lại</span>
            </button>
            <button
              type="button"
              onClick={() => markCard(true)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#244F44] px-3 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#1B3D34]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Đã thuộc (+{knownSet.has(currentCard.id) ? 5 : 15} XP)
              </span>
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
              Space lật • ←/→ chuyển • 1 Ôn lại • 2 Đã thuộc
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
    </div>
  );
}
