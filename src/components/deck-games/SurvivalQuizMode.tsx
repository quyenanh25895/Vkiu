"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import type { PairDeckItem } from "@/lib/game-deck";
import {
  buildSurvivalQuizRound,
  playDeckSfx,
  type SurvivalQuizQuestion,
} from "@/lib/deck-study";

interface SurvivalQuizModeProps {
  items: PairDeckItem[];
  bestScore: number;
  soundOn: boolean;
  onMarkItem: (itemId: string, isKnown: boolean, xpDelta: number) => void;
  onFinishRun: (result: { score: number; xpEarned: number }) => boolean;
  onCelebrate: () => void;
}

const QUESTION_SECONDS = 12;
const MAX_HEARTS = 3;

export function SurvivalQuizMode({
  items,
  bestScore,
  soundOn,
  onMarkItem,
  onFinishRun,
  onCelebrate,
}: SurvivalQuizModeProps) {
  const [phase, setPhase] = useState<"ready" | "playing" | "summary">("ready");
  const [swapSides, setSwapSides] = useState(false);
  const [questions, setQuestions] = useState<SurvivalQuizQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [wrongRecap, setWrongRecap] = useState<
    Array<{ prompt: string; correctAnswer: string; note: string }>
  >([]);

  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const currentQuestion = questions[qIndex] ?? null;
  const answered = selectedOption !== null || timedOut;

  function startRun(nextSwap = swapSides) {
    const built = buildSurvivalQuizRound(items, nextSwap);
    setQuestions(built);
    setQIndex(0);
    setHearts(MAX_HEARTS);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setCorrectCount(0);
    setSecondsLeft(QUESTION_SECONDS);
    setSelectedOption(null);
    setTimedOut(false);
    setIsNewRecord(false);
    setWrongRecap([]);
    setPhase("playing");
  }

  const finishGame = useCallback(
    (finalScore: number, wonAll: boolean, finalCorrect: number) => {
      const xpEarned =
        finalCorrect > 0 ? Math.max(20, Math.round(finalScore / 20)) : 0;
      const brokeRecord = onFinishRun({ score: finalScore, xpEarned });
      setIsNewRecord(brokeRecord);
      setPhase("summary");
      if (wonAll || brokeRecord) {
        playDeckSfx("victory", soundOnRef.current);
        onCelebrate();
      } else {
        playDeckSfx("gameover", soundOnRef.current);
      }
    },
    [onCelebrate, onFinishRun]
  );

  // Đếm ngược mỗi câu (không reset khi bật/tắt tiếng)
  useEffect(() => {
    if (phase !== "playing" || answered || !currentQuestion) return;
    if (secondsLeft <= 0) {
      setTimedOut(true);
      setCombo(0);
      setHearts((h) => Math.max(0, h - 1));
      setWrongRecap((prev) => [
        ...prev,
        {
          prompt: currentQuestion.prompt,
          correctAnswer: currentQuestion.correctAnswer,
          note: currentQuestion.note,
        },
      ]);
      onMarkItem(currentQuestion.itemId, false, 0);
      playDeckSfx("wrong", soundOnRef.current);
      return;
    }

    const timer = setTimeout(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [answered, currentQuestion, onMarkItem, phase, secondsLeft]);

  function handleSelectOption(option: string) {
    if (answered || !currentQuestion) return;
    setSelectedOption(option);

    const isCorrect =
      option.trim().toLowerCase() ===
      currentQuestion.correctAnswer.trim().toLowerCase();

    if (isCorrect) {
      const nextCombo = combo + 1;
      const multiplier = Math.min(4, 1 + Math.floor(nextCombo / 3));
      const speedBonus = secondsLeft * 10;
      const earned = (100 + speedBonus) * multiplier;
      setScore((s) => s + earned);
      setCombo(nextCombo);
      setBestCombo((b) => Math.max(b, nextCombo));
      setCorrectCount((c) => c + 1);
      onMarkItem(currentQuestion.itemId, true, 12);
      playDeckSfx(nextCombo >= 3 ? "combo" : "correct", soundOn);
    } else {
      setCombo(0);
      setHearts((h) => Math.max(0, h - 1));
      setWrongRecap((prev) => [
        ...prev,
        {
          prompt: currentQuestion.prompt,
          correctAnswer: currentQuestion.correctAnswer,
          note: currentQuestion.note,
        },
      ]);
      onMarkItem(currentQuestion.itemId, false, 0);
      playDeckSfx("wrong", soundOn);
    }
  }

  function handleNextStep() {
    if (hearts <= 0) {
      finishGame(score, false, correctCount);
      return;
    }
    if (qIndex + 1 >= questions.length) {
      finishGame(score, correctCount > 0, correctCount);
      return;
    }
    setQIndex((idx) => idx + 1);
    setSelectedOption(null);
    setTimedOut(false);
    setSecondsLeft(QUESTION_SECONDS);
  }

  // ===== MÀN HÌNH SẴN SÀNG =====
  if (phase === "ready") {
    return (
      <div className="editorial-card mx-auto max-w-2xl rounded-3xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#8F2D22] text-white shadow-sm">
          <Heart className="h-7 w-7 fill-current" />
        </div>
        <h3 className="font-display mt-3 text-2xl font-bold text-[#1C1917]">
          Trắc nghiệm Sinh tồn 3 Tim
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
          Chinh phục toàn bộ <strong>{items.length} thẻ</strong> với{" "}
          <strong>3 trái tim</strong> và <strong>{QUESTION_SECONDS} giây/câu</strong>.
          Trả lời đúng liên tiếp để nhân Combo lên đến <strong>x4 điểm</strong>!
        </p>

        {bestScore > 0 && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#B8925A]/60 bg-[#FAF5EA] px-3.5 py-1 text-xs font-bold text-[#8F2D22]">
            <Trophy className="h-3.5 w-3.5" />
            Kỷ lục cá nhân: {bestScore.toLocaleString("vi-VN")} điểm
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setSwapSides((s) => !s)}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              swapSides
                ? "border-[#B8925A] bg-[#FAF5EA] text-[#8F2D22]"
                : "border-[#D8CCB8] bg-white text-[#3A332C] hover:bg-[#FAF6EE]"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>
              {swapSides
                ? "Chiều hỏi: Mặt sau → Tìm Mặt trước"
                : "Chiều hỏi: Mặt trước → Tìm Mặt sau"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => startRun()}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#8F2D22] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#732219]"
          >
            <Play className="h-4 w-4" />
            <span>Bắt đầu Sinh tồn!</span>
          </button>
        </div>
      </div>
    );
  }

  // ===== MÀN HÌNH TỔNG KẾT =====
  if (phase === "summary") {
    const wonAll = hearts > 0 && correctCount > 0;
    const accuracy =
      questions.length > 0
        ? Math.round((correctCount / Math.min(qIndex + 1, questions.length)) * 100)
        : 0;

    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="editorial-card rounded-3xl p-6 text-center sm:p-8">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold ${
              wonAll
                ? "bg-[#EDF5F2] text-[#244F44]"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {wonAll
              ? "Vượt ải toàn thắng!"
              : hearts <= 0
                ? "Hết 3 tim — Cố lên lượt sau nhé!"
                : "Hoàn thành lượt — Chưa có câu đúng, thử lại nhé!"}
          </span>

          {isNewRecord && (
            <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-[#8F2D22]">
              ★ PHÁ KỶ LỤC CÁ NHÂN MỚI ★
            </p>
          )}

          <p className="font-display mt-2 text-4xl font-extrabold text-[#8F2D22] tabular-nums">
            {score.toLocaleString("vi-VN")} điểm
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-semibold text-[#57534E]">Đúng</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#244F44] tabular-nums">
                {correctCount}/{questions.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-semibold text-[#57534E]">Chính xác</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#1C1917] tabular-nums">
                {accuracy}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3">
              <p className="text-[11px] font-semibold text-[#57534E]">Combo max</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#8F2D22] tabular-nums">
                x{bestCombo}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => startRun()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#8F2D22] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#732219]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Chơi lại lượt mới</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !swapSides;
                setSwapSides(next);
                startRun(next);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-white px-4 py-2.5 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Đảo mặt &amp; Chơi lại</span>
            </button>
          </div>
        </div>

        {wrongRecap.length > 0 && (
          <div className="editorial-card rounded-2xl p-4 sm:p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#8F2D22]">
              Các câu vừa sai — Nhớ ngay trước khi chơi lại ({wrongRecap.length})
            </p>
            <div className="mt-3 space-y-2">
              {wrongRecap.map((w, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-red-200/70 bg-red-50/50 p-3 text-xs"
                >
                  <p className="font-bold text-[#1C1917]">{w.prompt}</p>
                  <p className="mt-0.5 font-semibold text-[#244F44]">
                    Đáp án đúng: {w.correctAnswer}
                  </p>
                  {w.note && <p className="mt-0.5 text-[#57534E]">{w.note}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===== MÀN HÌNH ĐANG CHƠI =====
  if (!currentQuestion) return null;
  const multiplier = Math.min(4, 1 + Math.floor(combo / 3));
  const timerPct = Math.round((secondsLeft / QUESTION_SECONDS) * 100);
  const timerColor =
    secondsLeft <= 3
      ? "bg-red-600"
      : secondsLeft <= 6
        ? "bg-amber-500"
        : "bg-[#244F44]";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* HUD: Tim + Câu + Combo + Điểm */}
      <div className="editorial-card rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1" aria-label={`Còn ${hearts} trên ${MAX_HEARTS} tim`}>
            {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
              <Heart
                key={idx}
                className={`h-5 w-5 transition-transform ${
                  idx < hearts
                    ? "fill-[#8F2D22] text-[#8F2D22]"
                    : "text-[#D8CCB8]"
                }`}
              />
            ))}
            <span className="ml-2 text-xs font-bold text-[#57534E] tabular-nums">
              Câu {qIndex + 1}/{questions.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                <Flame className="h-3.5 w-3.5 text-[#8F2D22]" />
                {combo} (x{multiplier})
              </span>
            )}
            <span className="rounded-xl bg-[#FAF5EA] px-3 py-1 font-mono text-sm font-extrabold text-[#8F2D22] tabular-nums">
              {score.toLocaleString("vi-VN")} đ
            </span>
          </div>
        </div>

        {/* Thanh đếm ngược 12s */}
        <div className="mt-3 flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[#57534E]" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#ECE3D3]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${timerColor}`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
          <span className="w-7 text-right font-mono text-xs font-bold text-[#1C1917] tabular-nums">
            {secondsLeft}s
          </span>
        </div>
      </div>

      {/* Thẻ câu hỏi */}
      <div className="editorial-card rounded-3xl p-5 sm:p-7">
        <p className="text-center text-[11px] font-bold uppercase tracking-wider text-[#8F2D22]">
          {swapSides ? "Chọn Mặt trước tương ứng" : "Chọn đáp án khớp chính xác"}
        </p>
        <h3 className="font-display mt-2 break-words text-center text-2xl font-bold leading-snug text-[#1C1917] sm:text-3xl">
          {currentQuestion.prompt}
        </h3>

        {/* 4 đáp án A/B/C/D */}
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          {currentQuestion.options.map((opt, idx) => {
            const letter = ["A", "B", "C", "D"][idx] ?? String(idx + 1);
            const isCorrectOpt =
              opt.trim().toLowerCase() ===
              currentQuestion.correctAnswer.trim().toLowerCase();
            const isChosen = selectedOption === opt;

            let cls =
              "border-[#E5DCCB] bg-[#FFFDF9] text-[#1C1917] hover:border-[#8F2D22] hover:bg-[#FAF5EA]";
            if (answered) {
              if (isCorrectOpt) {
                cls = "border-[#244F44] bg-[#EDF5F2] text-[#244F44] ring-2 ring-[#244F44]/20";
              } else if (isChosen) {
                cls = "border-red-500 bg-red-50 text-red-800";
              } else {
                cls = "border-[#EFE7D8] bg-[#FAF6EE]/60 text-[#8C8479] opacity-65";
              }
            }

            return (
              <button
                key={`${letter}-${opt}`}
                type="button"
                disabled={answered}
                onClick={() => handleSelectOption(opt)}
                className={`flex min-h-[60px] w-full min-w-0 items-center gap-3 rounded-2xl border-2 p-3.5 text-left text-sm font-semibold transition-all ${cls}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/5 text-xs font-extrabold">
                  {letter}
                </span>
                <span className="min-w-0 flex-1 break-words leading-snug">
                  {opt}
                </span>
                {answered && isCorrectOpt && (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#244F44]" />
                )}
                {answered && isChosen && !isCorrectOpt && (
                  <XCircle className="h-5 w-5 shrink-0 text-red-600" />
                )}
              </button>
            );
          })}
        </div>

        {/* Phản hồi sau khi chọn + nút Tiếp tục */}
        {answered && (
          <div className="mt-5 space-y-3 border-t border-[#ECE3D3] pt-4">
            <div
              className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
                !timedOut &&
                selectedOption?.trim().toLowerCase() ===
                  currentQuestion.correctAnswer.trim().toLowerCase()
                  ? "border-[#244F44]/30 bg-[#EDF5F2] text-[#1C1917]"
                  : "border-red-200 bg-red-50 text-red-900"
              }`}
            >
              <p className="font-bold">
                {timedOut
                  ? `Hết giờ! Đáp án đúng: ${currentQuestion.correctAnswer}`
                  : selectedOption?.trim().toLowerCase() ===
                      currentQuestion.correctAnswer.trim().toLowerCase()
                    ? "Chính xác! +XP & tự động đánh dấu Đã thuộc"
                    : `Chưa chính xác! Đáp án đúng: ${currentQuestion.correctAnswer}`}
              </p>
              {currentQuestion.note && (
                <p className="mt-1 text-[#3A332C]">
                  <strong>Ghi chú:</strong> {currentQuestion.note}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1C1917] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3A332C]"
            >
              {hearts <= 0
                ? "Xem tổng kết lượt chơi"
                : qIndex + 1 >= questions.length
                  ? "Hoàn thành & Nhận thưởng!"
                  : "Câu tiếp theo →"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
