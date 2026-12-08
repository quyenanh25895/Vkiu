"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Heart,
  Layers,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { formatMatchDuration, type PairDeckItem } from "@/lib/game-deck";
import {
  EMPTY_DECK_PROGRESS,
  getMasteryRank,
  loadDeckProgress,
  saveDeckProgress,
  type DeckProgress,
  type StudyModeId,
} from "@/lib/deck-study";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { SwipeFlashcardsMode } from "@/components/deck-games/SwipeFlashcardsMode";
import { SurvivalQuizMode } from "@/components/deck-games/SurvivalQuizMode";
import { SoloMatchMode } from "@/components/deck-games/SoloMatchMode";
import { SpeedTrueFalseMode } from "@/components/deck-games/SpeedTrueFalseMode";

interface FlashcardStudyDeckProps {
  deckId: string;
  title: string;
  targetGrade: string;
  description: string;
  isPublic: boolean;
  items: PairDeckItem[];
}

const MODE_TABS: Array<{
  id: StudyModeId;
  label: string;
  subtitle: string;
  icon: typeof BookOpen;
  activeClass: string;
}> = [
  {
    id: "flashcards",
    label: "Lật thẻ 3D",
    subtitle: "Quẹt & Giọng đọc",
    icon: BookOpen,
    activeClass: "border-[#244F44] bg-[#EDF5F2] text-[#244F44] shadow-xs",
  },
  {
    id: "survival",
    label: "Sinh tồn 3 Tim",
    subtitle: "Trắc nghiệm Combo",
    icon: Heart,
    activeClass: "border-[#8F2D22] bg-[#FAF2E8] text-[#8F2D22] shadow-xs",
  },
  {
    id: "solo-match",
    label: "Ghép đôi Kỷ lục",
    subtitle: "Đua bấm giây 0,1s",
    icon: Layers,
    activeClass: "border-[#244F44] bg-[#EDF5F2] text-[#244F44] shadow-xs",
  },
  {
    id: "true-false",
    label: "Đúng / Sai 45s",
    subtitle: "Phản xạ hỏa tốc",
    icon: Zap,
    activeClass: "border-[#9A6B2F] bg-[#FAF5EA] text-[#8F2D22] shadow-xs",
  },
];

export function FlashcardStudyDeck({
  deckId,
  title,
  targetGrade,
  description,
  isPublic,
  items,
}: FlashcardStudyDeckProps) {
  const [activeMode, setActiveMode] = useState<StudyModeId>("flashcards");
  const [soundOn, setSoundOn] = useState(true);
  const [confettiKey, setConfettiKey] = useState(0);
  const [hydratedDeckId, setHydratedDeckId] = useState<string | null>(null);
  const [progress, setProgress] = useState<DeckProgress>(EMPTY_DECK_PROGRESS);

  const validIdSet = useMemo(() => new Set(items.map((i) => i.id)), [items]);

  // Nạp tiến độ & kỷ lục của bộ thẻ từ localStorage (gắn theo deckId để không bao giờ ghi đè chéo)
  useEffect(() => {
    setProgress(loadDeckProgress(deckId, validIdSet));
    setHydratedDeckId(deckId);
  }, [deckId, validIdSet]);

  // Lưu tự động mỗi khi tiến độ thay đổi cho đúng deckId đã hydrate
  useEffect(() => {
    if (hydratedDeckId !== deckId) return;
    saveDeckProgress(deckId, progress);
  }, [deckId, hydratedDeckId, progress]);

  const triggerConfetti = useCallback(() => {
    setConfettiKey((k) => k + 1);
  }, []);

  const handleMarkItem = useCallback(
    (itemId: string, isKnown: boolean, xpDelta: number) => {
      setProgress((prev) => {
        const has = prev.knownIds.includes(itemId);
        let nextKnown = prev.knownIds;
        if (isKnown && !has) {
          nextKnown = [...prev.knownIds, itemId];
        } else if (!isKnown && has) {
          nextKnown = prev.knownIds.filter((id) => id !== itemId);
        }
        return {
          ...prev,
          knownIds: nextKnown,
          xp: prev.xp + Math.max(0, xpDelta),
        };
      });
    },
    []
  );

  const handleFinishSurvival = useCallback(
    (result: { score: number; xpEarned: number }) => {
      const brokeRecord = result.score > progress.bestSurvivalScore;
      setProgress((prev) => ({
        ...prev,
        xp: prev.xp + result.xpEarned,
        bestSurvivalScore: Math.max(prev.bestSurvivalScore, result.score),
        totalSessions: prev.totalSessions + 1,
      }));
      return brokeRecord;
    },
    [progress.bestSurvivalScore]
  );

  const handleFinishSoloMatch = useCallback(
    (result: { durationMs: number; xpEarned: number }) => {
      const brokeRecord =
        progress.bestMatchMs === null || result.durationMs < progress.bestMatchMs;
      setProgress((prev) => ({
        ...prev,
        xp: prev.xp + result.xpEarned,
        bestMatchMs:
          prev.bestMatchMs === null
            ? result.durationMs
            : Math.min(prev.bestMatchMs, result.durationMs),
        totalSessions: prev.totalSessions + 1,
      }));
      return brokeRecord;
    },
    [progress.bestMatchMs]
  );

  const handleFinishTrueFalse = useCallback(
    (result: { score: number; bestStreak: number; xpEarned: number }) => {
      const brokeRecord =
        result.score > progress.bestTrueFalseScore ||
        result.bestStreak > progress.bestTrueFalseStreak;
      setProgress((prev) => ({
        ...prev,
        xp: prev.xp + result.xpEarned,
        bestTrueFalseScore: Math.max(prev.bestTrueFalseScore, result.score),
        bestTrueFalseStreak: Math.max(prev.bestTrueFalseStreak, result.bestStreak),
        totalSessions: prev.totalSessions + 1,
      }));
      return brokeRecord;
    },
    [progress.bestTrueFalseScore, progress.bestTrueFalseStreak]
  );

  const handleResetKnownCards = useCallback(() => {
    setProgress((prev) => ({ ...prev, knownIds: [] }));
  }, []);

  const handleResetAllProgress = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Đặt lại toàn bộ tiến độ, điểm XP và kỷ lục cá nhân của bộ thẻ này?"
      )
    ) {
      return;
    }
    setProgress(EMPTY_DECK_PROGRESS);
  }, []);

  const knownSet = useMemo(
    () => new Set(progress.knownIds),
    [progress.knownIds]
  );
  const knownCount = progress.knownIds.length;
  const progressPct =
    items.length > 0 ? Math.round((knownCount / items.length) * 100) : 0;
  const rank = getMasteryRank(progress.xp);

  const hasAnyRecord =
    progress.bestSurvivalScore > 0 ||
    progress.bestMatchMs !== null ||
    progress.bestTrueFalseScore > 0;

  return (
    <div className="space-y-6">
      <ConfettiBurst triggerKey={confettiKey} />

      {/* Đầu trang & Bảng Thành thạo + XP */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/choi"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F2D22] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại Trung tâm Trò chơi</span>
          </Link>

          <div className="flex items-center gap-2">
            {!isPublic && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                Xem trước giáo viên (Nội bộ)
              </span>
            )}
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? "Tắt âm thanh hiệu ứng" : "Bật âm thanh hiệu ứng"}
              aria-label={soundOn ? "Tắt âm thanh" : "Bật âm thanh"}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-1 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
            >
              {soundOn ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-[#244F44]" />
                  <span>Âm thanh</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-[#78716C]" />
                  <span>Đã tắt tiếng</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="editorial-card overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#244F44] via-[#B8925A] to-[#8F2D22]" />
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF5F2] px-2.5 py-0.5 font-bold text-[#244F44]">
                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                    {items.length} thẻ
                  </span>
                  {targetGrade && (
                    <span className="rounded-full bg-[#FAF5EA] px-2.5 py-0.5 font-bold text-[#8F2D22]">
                      Ngữ văn Lớp {targetGrade}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${rank.colorClass}`}
                  >
                    <Award className="h-3.5 w-3.5 shrink-0" />
                    Cấp {rank.level}: {rank.label}
                  </span>
                </div>
                <h1 className="font-display mt-2 break-words text-2xl font-bold text-[#1C1917] sm:text-3xl">
                  {title}
                </h1>
                {description && (
                  <p className="mt-1 break-words text-sm text-[#57534E]">
                    {description}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-[#B8925A]/50 bg-[#FAF5EA] px-3.5 py-2">
                <Sparkles className="h-4 w-4 text-[#8F2D22]" />
                <div className="text-right leading-tight">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                    Điểm XP
                  </p>
                  <p className="font-mono text-base font-extrabold text-[#8F2D22] tabular-nums">
                    {progress.xp.toLocaleString("vi-VN")}
                  </p>
                </div>
              </div>
            </div>

            {/* Thanh tiến độ thuộc thẻ dùng chung cho cả 4 chế độ */}
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span className="text-[#244F44]">
                  Mức độ thành thạo: {knownCount}/{items.length} thẻ ({progressPct}%)
                </span>
                {rank.nextXp !== null ? (
                  <span className="text-[#57534E] tabular-nums">
                    Còn {Math.max(0, rank.nextXp - progress.xp)} XP lên bậc tiếp theo
                  </span>
                ) : (
                  <span className="font-bold text-[#8F2D22]">
                    ★ Đã đạt cấp bậc cao nhất!
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#244F44] to-[#B8925A] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Dải kỷ lục cá nhân nếu đã chơi ít nhất 1 chế độ */}
            {hasAnyRecord && (
              <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#EFE7D8] pt-3 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[#57534E]">
                  <Trophy className="h-3.5 w-3.5 text-[#B8925A]" />
                  Kỷ lục của em:
                </span>
                {progress.bestSurvivalScore > 0 && (
                  <span className="rounded-full bg-[#FAF2E8] px-2.5 py-0.5 text-[#8F2D22] tabular-nums">
                    Sinh tồn: {progress.bestSurvivalScore.toLocaleString("vi-VN")}đ
                  </span>
                )}
                {progress.bestMatchMs !== null && (
                  <span className="rounded-full bg-[#EDF5F2] px-2.5 py-0.5 text-[#244F44] tabular-nums">
                    Ghép đôi: {formatMatchDuration(progress.bestMatchMs)}
                  </span>
                )}
                {progress.bestTrueFalseScore > 0 && (
                  <span className="rounded-full bg-amber-100/80 px-2.5 py-0.5 text-amber-900 tabular-nums">
                    Đúng/Sai: {progress.bestTrueFalseScore.toLocaleString("vi-VN")}đ (x{progress.bestTrueFalseStreak})
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bộ chọn 4 chế độ trò chơi (2x2 trên mobile, 4 cột trên desktop) */}
        <div
          role="tablist"
          aria-label="Chọn chế độ trò chơi ôn tập"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="deck-game-tabpanel"
                onClick={() => setActiveMode(tab.id)}
                className={`flex min-h-[58px] min-w-0 items-center gap-2 rounded-2xl border-2 px-2.5 py-2 text-left transition-all sm:gap-2.5 sm:px-3 sm:py-2.5 ${
                  isActive
                    ? tab.activeClass
                    : "border-[#E5DCCB] bg-[#FFFDF9] text-[#4A433C] hover:border-[#B8925A]/70 hover:bg-[#FAF6EE]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold sm:text-sm">
                    {tab.label}
                  </p>
                  <p className="truncate text-[10px] opacity-80 sm:text-[11px]">
                    {tab.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sân chơi tương ứng chế độ đang chọn */}
      <div
        id="deck-game-tabpanel"
        role="tabpanel"
        aria-labelledby={`tab-${activeMode}`}
      >
        {activeMode === "flashcards" && (
          <SwipeFlashcardsMode
            items={items}
            knownIds={progress.knownIds}
            soundOn={soundOn}
            onMarkItem={handleMarkItem}
            onResetKnownCards={handleResetKnownCards}
            onCelebrate={triggerConfetti}
          />
        )}

        {activeMode === "survival" && (
          <SurvivalQuizMode
            items={items}
            bestScore={progress.bestSurvivalScore}
            soundOn={soundOn}
            onMarkItem={handleMarkItem}
            onFinishRun={handleFinishSurvival}
            onCelebrate={triggerConfetti}
          />
        )}

        {activeMode === "solo-match" && (
          <SoloMatchMode
            items={items}
            bestMatchMs={progress.bestMatchMs}
            soundOn={soundOn}
            onMarkItem={handleMarkItem}
            onFinishRun={handleFinishSoloMatch}
            onCelebrate={triggerConfetti}
          />
        )}

        {activeMode === "true-false" && (
          <SpeedTrueFalseMode
            items={items}
            bestScore={progress.bestTrueFalseScore}
            bestStreak={progress.bestTrueFalseStreak}
            soundOn={soundOn}
            onMarkItem={handleMarkItem}
            onFinishRun={handleFinishTrueFalse}
            onCelebrate={triggerConfetti}
          />
        )}
      </div>

      {/* Bảng tra cứu nhanh toàn bộ thẻ & nút đặt lại tiến độ */}
      <details className="editorial-card rounded-3xl p-5 sm:p-6">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-sm font-bold text-[#1C1917]">
          <span>Tra cứu nhanh toàn bộ {items.length} thẻ trong bộ này</span>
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
        {(progress.xp > 0 || knownCount > 0) && (
          <div className="mt-4 border-t border-[#ECE3D3] pt-3 text-right">
            <button
              type="button"
              onClick={handleResetAllProgress}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-white px-3 py-1.5 text-xs font-semibold text-[#57534E] hover:border-red-300 hover:text-red-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại tiến độ &amp; kỷ lục bộ thẻ này</span>
            </button>
          </div>
        )}
      </details>
    </div>
  );
}
