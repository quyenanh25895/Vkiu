"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import type { PairDeckItem } from "@/lib/game-deck";
import {
  buildTrueFalseStatement,
  playDeckSfx,
  type TrueFalseStatement,
} from "@/lib/deck-study";

interface SpeedTrueFalseModeProps {
  items: PairDeckItem[];
  bestScore: number;
  bestStreak: number;
  soundOn: boolean;
  onMarkItem: (itemId: string, isKnown: boolean, xpDelta: number) => void;
  onFinishRun: (result: {
    score: number;
    bestStreak: number;
    xpEarned: number;
  }) => boolean;
  onCelebrate: () => void;
}

const ROUND_SECONDS = 45;

export function SpeedTrueFalseMode({
  items,
  bestScore,
  bestStreak,
  soundOn,
  onMarkItem,
  onFinishRun,
  onCelebrate,
}: SpeedTrueFalseModeProps) {
  const [phase, setPhase] = useState<"ready" | "playing" | "summary">("ready");
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [runBestStreak, setRunBestStreak] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [statement, setStatement] = useState<TrueFalseStatement | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [missedList, setMissedList] = useState<
    Array<{ prompt: string; actualAnswer: string }>
  >([]);

  const finishedRef = useRef(false);
  const scoreRef = useRef(0);
  const bestStreakRef = useRef(0);
  const correctCountRef = useRef(0);

  scoreRef.current = score;
  bestStreakRef.current = runBestStreak;
  correctCountRef.current = correctCount;

  function startRun() {
    finishedRef.current = false;
    setTimeLeft(ROUND_SECONDS);
    setScore(0);
    setStreak(0);
    setRunBestStreak(0);
    setTotalAnswered(0);
    setCorrectCount(0);
    setFeedback(null);
    setIsNewRecord(false);
    setMissedList([]);
    setStatement(buildTrueFalseStatement(items, false));
    setPhase("playing");
  }

  const finishRun = useCallback(
    (finalScore: number, finalBestStreak: number, finalCorrect: number) => {
      const xpEarned =
        finalCorrect > 0 ? Math.max(15, Math.round(finalScore / 25)) : 0;
      const brokeRecord = onFinishRun({
        score: finalScore,
        bestStreak: finalBestStreak,
        xpEarned,
      });
      setIsNewRecord(brokeRecord);
      setPhase("summary");
      if (brokeRecord || finalScore >= 600) {
        playDeckSfx("victory", soundOn);
        onCelebrate();
      } else {
        playDeckSfx("flip", soundOn);
      }
    },
    [onCelebrate, onFinishRun, soundOn]
  );

  // Đồng hồ 45 giây chạy ổn định 1 giây/nhịp, không bị reset khi trả lời nhanh
  useEffect(() => {
    if (phase !== "playing") return;
    const id = setInterval(() => {
      setTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // Chốt điểm đúng 1 lần khi hết giờ
  useEffect(() => {
    if (phase !== "playing" || timeLeft > 0 || finishedRef.current) return;
    finishedRef.current = true;
    finishRun(scoreRef.current, bestStreakRef.current, correctCountRef.current);
  }, [finishRun, phase, timeLeft]);

  const handleAnswer = useCallback(
    (playerSaysTrue: boolean) => {
      if (phase !== "playing" || !statement) return;
      const isRight = playerSaysTrue === statement.isTrue;
      setTotalAnswered((n) => n + 1);

      if (isRight) {
        const nextStreak = streak + 1;
        const mult = Math.min(3, 1 + Math.floor(nextStreak / 4));
        const earned = 50 * mult;
        const bonusSec = nextStreak > 0 && nextStreak % 5 === 0 ? 2 : 0;

        setScore((s) => s + earned);
        setStreak(nextStreak);
        setRunBestStreak((b) => Math.max(b, nextStreak));
        setCorrectCount((c) => c + 1);
        if (bonusSec > 0) {
          setTimeLeft((t) => Math.min(ROUND_SECONDS + 15, t + bonusSec));
        }
        onMarkItem(statement.itemId, true, 6);
        playDeckSfx(bonusSec > 0 ? "combo" : "correct", soundOn);
        setFeedback({
          ok: true,
          message:
            bonusSec > 0
              ? `Chính xác! +${earned}đ & Thưởng +2 giây!`
              : `Chính xác! +${earned}đ`,
        });
      } else {
        setStreak(0);
        setTimeLeft((t) => Math.max(0, t - 2));
        onMarkItem(statement.itemId, false, 0);
        playDeckSfx("wrong", soundOn);
        setFeedback({
          ok: false,
          message: `Nhầm (-2s)! Đúng phải là: ${statement.actualAnswer}`,
        });
        setMissedList((prev) => {
          if (prev.some((m) => m.prompt === statement.prompt)) return prev;
          return [
            ...prev,
            { prompt: statement.prompt, actualAnswer: statement.actualAnswer },
          ];
        });
      }

      setStatement(buildTrueFalseStatement(items, false, statement.itemId));
    },
    [items, onMarkItem, phase, soundOn, statement, streak]
  );

  // Phím tắt ← (Sai) / → (Đúng)
  useEffect(() => {
    if (phase !== "playing") return;
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleAnswer(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleAnswer(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleAnswer, phase]);

  if (phase === "ready") {
    return (
      <div className="editorial-card mx-auto max-w-2xl rounded-3xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#9A6B2F] text-white shadow-sm">
          <Zap className="h-7 w-7" />
        </div>
        <h3 className="font-display mt-3 text-2xl font-bold text-[#1C1917]">
          Phản xạ Đúng / Sai Tốc độ ({ROUND_SECONDS} giây)
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
          Đọc nhanh cặp hiển thị rồi chọn <strong>ĐÚNG</strong> hoặc{" "}
          <strong>SAI</strong> trong tích tắc! Mỗi chuỗi <strong>5 câu đúng liên tiếp</strong> được cộng thêm{" "}
          <strong>+2 giây</strong>; trả lời nhầm bị trừ 2 giây.
        </p>

        {(bestScore > 0 || bestStreak > 0) && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {bestScore > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B8925A]/60 bg-[#FAF5EA] px-3 py-1 text-xs font-bold text-[#8F2D22]">
                <Trophy className="h-3.5 w-3.5" />
                Kỷ lục: {bestScore.toLocaleString("vi-VN")} đ
              </span>
            )}
            {bestStreak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                <Flame className="h-3.5 w-3.5" />
                Chuỗi dài nhất: {bestStreak}
              </span>
            )}
          </div>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={startRun}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#9A6B2F] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#7D5522]"
          >
            <Play className="h-4 w-4" />
            <span>Bắt đầu thử thách {ROUND_SECONDS}s!</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === "summary") {
    const accuracy =
      totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="editorial-card rounded-3xl p-6 text-center sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF5EA] px-3.5 py-1 text-xs font-bold text-[#8F2D22]">
            <Sparkles className="h-3.5 w-3.5" />
            Hết giờ! Tổng kết Phản xạ Tốc độ
          </span>

          {isNewRecord && (
            <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-[#244F44]">
              ★ PHÁ KỶ LỤC CÁ NHÂN MỚI ★
            </p>
          )}

          <p className="font-display mt-2 text-4xl font-extrabold text-[#9A6B2F] tabular-nums">
            {score.toLocaleString("vi-VN")} điểm
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-semibold text-[#57534E]">Đã trả lời</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#1C1917] tabular-nums">
                {correctCount}/{totalAnswered}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-semibold text-[#57534E]">Chính xác</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#244F44] tabular-nums">
                {accuracy}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-semibold text-[#57534E]">Chuỗi max</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#8F2D22] tabular-nums">
                x{runBestStreak}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={startRun}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#9A6B2F] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#7D5522]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Chơi lại {ROUND_SECONDS} giây nữa!</span>
            </button>
          </div>
        </div>

        {missedList.length > 0 && (
          <div className="editorial-card rounded-2xl p-4 sm:p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#8F2D22]">
              Cặp em vừa bị nhầm ({missedList.length})
            </p>
            <div className="mt-3 space-y-2">
              {missedList.map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
                >
                  <p className="font-bold text-[#1C1917]">{m.prompt}</p>
                  <p className="mt-0.5 font-semibold text-[#244F44]">
                    Đáp án đúng: {m.actualAnswer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!statement) return null;
  const pct = Math.min(100, Math.round((timeLeft / ROUND_SECONDS) * 100));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="editorial-card rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 font-mono text-sm font-extrabold tabular-nums ${
                timeLeft <= 8
                  ? "bg-red-600 text-white"
                  : "bg-[#1C1917] text-[#FFFDF9]"
              }`}
            >
              <Clock className="h-4 w-4" />
              {timeLeft}s
            </span>
            {streak >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                <Flame className="h-3.5 w-3.5 text-[#8F2D22]" />
                Chuỗi {streak}
              </span>
            )}
          </div>
          <span className="font-mono text-base font-extrabold text-[#9A6B2F] tabular-nums">
            {score.toLocaleString("vi-VN")} đ
          </span>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              timeLeft <= 8 ? "bg-red-600" : "bg-[#9A6B2F]"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-2 text-center text-xs font-bold ${
            feedback.ok
              ? "border-[#244F44]/25 bg-[#EDF5F2] text-[#244F44]"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="editorial-card rounded-3xl p-5 text-center sm:p-8">
        <span className="rounded-full bg-[#FAF5EA] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8F2D22]">
          Cặp ghép này ĐÚNG hay SAI?
        </span>

        <p className="font-display mt-4 break-words text-2xl font-bold text-[#1C1917] sm:text-3xl">
          {statement.prompt}
        </p>

        <div className="my-3 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-[#9A6B2F]">
          <span className="h-px w-10 bg-[#D8CCB8]" />
          <span>khớp với</span>
          <span className="h-px w-10 bg-[#D8CCB8]" />
        </div>

        <p className="font-display break-words text-xl font-bold text-[#244F44] sm:text-2xl">
          {statement.shownAnswer}
        </p>

        <div className="mt-7 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleAnswer(false)}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-red-300 bg-red-50 px-4 py-3 text-base font-extrabold text-red-700 transition-transform hover:bg-red-100 active:scale-[0.98]"
          >
            <X className="h-5 w-5" />
            <span>SAI</span>
          </button>
          <button
            type="button"
            onClick={() => handleAnswer(true)}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#244F44] px-4 py-3 text-base font-extrabold text-white shadow-sm transition-transform hover:bg-[#1B3D34] active:scale-[0.98]"
          >
            <Check className="h-5 w-5" />
            <span>ĐÚNG</span>
          </button>
        </div>

        <p className="mt-3 hidden text-[11px] text-[#78716C] sm:block">
          Phím tắt: Mũi tên ← chọn SAI • Mũi tên → chọn ĐÚNG
        </p>
      </div>
    </div>
  );
}
