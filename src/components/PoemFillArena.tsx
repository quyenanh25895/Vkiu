"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Feather,
  Flame,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { GAME_AVATARS, type LeaderboardEntry } from "@/lib/game";
import type { PublicPoemFillQuestion } from "@/lib/game-deck";
import { playGameSound } from "@/lib/game-sound";

interface PoemParticipantState {
  id: string;
  playerToken: string;
  nickname: string;
  avatar: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  currentIndex: number;
  finished: boolean;
}

interface PoemFeedbackState {
  isCorrect: boolean;
  timedOut: boolean;
  correctAnswers: string[];
  completedText: string;
  explanationMarkdown: string;
  earnedPoints: number;
  isFinished: boolean;
}

interface PoemFillArenaProps {
  pinCode: string;
  roomTitle: string;
  roomStatus: string;
  secondsPerQuestion: number;
  totalQuestions: number;
  defaultNickname: string;
  initialLeaderboard: LeaderboardEntry[];
}

export function PoemFillArena({
  pinCode,
  roomTitle,
  roomStatus,
  secondsPerQuestion,
  totalQuestions,
  defaultNickname,
  initialLeaderboard,
}: PoemFillArenaProps) {
  const storageKey = `quizznv_game_token_${pinCode}`;
  const effectiveSeconds = secondsPerQuestion > 0 ? secondsPerQuestion : 30;

  const [phase, setPhase] = useState<
    "CHECKING" | "JOIN" | "PLAYING" | "FEEDBACK" | "FINISHED"
  >("CHECKING");
  const [nickname, setNickname] = useState(defaultNickname);
  const [avatar, setAvatar] = useState<string>(GAME_AVATARS[2] ?? GAME_AVATARS[0]);
  const [participant, setParticipant] = useState<PoemParticipantState | null>(
    null
  );
  const [currentQuestion, setCurrentQuestion] =
    useState<PublicPoemFillQuestion | null>(null);
  const [slotWordIndices, setSlotWordIndices] = useState<Array<number | null>>(
    []
  );
  const [secondsLeft, setSecondsLeft] = useState(effectiveSeconds);
  const [feedback, setFeedback] = useState<PoemFeedbackState | null>(null);
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);
  const [roomClosedNotice, setRoomClosedNotice] = useState(
    roomStatus !== "OPEN"
  );
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshingBoard, setRefreshingBoard] = useState(false);

  const submittedQuestionIdRef = useRef<string | null>(null);
  const deadlineMsRef = useRef<number>(0);
  const lastTickSecRef = useRef<number>(-1);
  const mutedRef = useRef<boolean>(false);
  const submitAnswerRef = useRef<(isTimeout: boolean) => Promise<void>>(
    async () => {}
  );

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    try {
      if (localStorage.getItem("vkiu_game_muted") === "1") {
        setMuted(true);
      }
    } catch {
      // ignore
    }
  }, []);

  function toggleMute() {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vkiu_game_muted", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  const enterPlayingQuestion = useCallback(
    (question: PublicPoemFillQuestion, remainingSec: number) => {
      submittedQuestionIdRef.current = null;
      const safeRemaining = Math.max(0, remainingSec);
      deadlineMsRef.current = Date.now() + safeRemaining * 1000;
      lastTickSecRef.current = safeRemaining;
      setFeedback(null);
      setCurrentQuestion(question);
      setSlotWordIndices(Array.from({ length: question.blankCount }, () => null));
      setSecondsLeft(safeRemaining);
      setPhase("PLAYING");
    },
    []
  );

  const refreshLeaderboard = useCallback(async () => {
    try {
      setRefreshingBoard(true);
      const res = await fetch(`/api/game/${pinCode}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        leaderboard?: LeaderboardEntry[];
        room?: { status?: string };
      };
      if (Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      if (data.room?.status && data.room.status !== "OPEN") {
        setRoomClosedNotice(true);
      }
    } catch {
      // ignore
    } finally {
      setRefreshingBoard(false);
    }
  }, [pinCode]);

  // Khôi phục phiên nếu học sinh F5
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedToken = window.sessionStorage.getItem(storageKey);
    if (!savedToken) {
      setPhase("JOIN");
      return;
    }

    let cancelled = false;
    fetch(`/api/game/${pinCode}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerToken: savedToken }),
    })
      .then(async (res) => {
        if (!res.ok) {
          window.sessionStorage.removeItem(storageKey);
          if (!cancelled) setPhase("JOIN");
          return;
        }
        const data = (await res.json()) as {
          participant: PoemParticipantState;
          currentPoemQuestion?: PublicPoemFillQuestion | null;
          remainingSeconds?: number;
          roomClosed?: boolean;
          leaderboard?: LeaderboardEntry[];
        };
        if (cancelled) return;
        setParticipant(data.participant);
        if (Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }
        if (data.participant.finished || data.roomClosed) {
          setRoomClosedNotice(Boolean(data.roomClosed));
          setPhase("FINISHED");
        } else if (data.currentPoemQuestion) {
          enterPlayingQuestion(
            data.currentPoemQuestion,
            data.remainingSeconds ?? effectiveSeconds
          );
        } else {
          setPhase("FINISHED");
        }
      })
      .catch(() => {
        if (!cancelled) setPhase("JOIN");
      });

    return () => {
      cancelled = true;
    };
  }, [pinCode, storageKey, effectiveSeconds, enterPlayingQuestion]);

  const submitAnswer = useCallback(
    async (isTimeout: boolean) => {
      if (!participant || !currentQuestion) return;
      if (submittedQuestionIdRef.current === currentQuestion.id) return;

      const selectedWords = isTimeout
        ? []
        : slotWordIndices.map((idx) =>
            idx !== null ? (currentQuestion.wordBank[idx] ?? "") : ""
          );

      if (!isTimeout && selectedWords.some((w) => !w)) {
        setError("Hãy điền đủ tất cả ô trống trước khi kiểm tra nhé.");
        return;
      }

      submittedQuestionIdRef.current = currentQuestion.id;
      setBusy(true);
      setError(null);

      try {
        const res = await fetch(`/api/game/${pinCode}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerToken: participant.playerToken,
            questionId: currentQuestion.id,
            selectedWords,
            timedOut: isTimeout,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          isCorrect?: boolean;
          timedOut?: boolean;
          correctAnswers?: string[];
          completedText?: string;
          explanationMarkdown?: string;
          earnedPoints?: number;
          totalScore?: number;
          streak?: number;
          bestStreak?: number;
          correctCount?: number;
          currentIndex?: number;
          isFinished?: boolean;
          leaderboard?: LeaderboardEntry[];
        };

        if (!res.ok) {
          submittedQuestionIdRef.current = null;
          setError(data.error ?? "Không thể chấm câu thơ này.");
          return;
        }

        const isCorrect = Boolean(data.isCorrect);
        const nextStreak = data.streak ?? 0;

        setParticipant((prev) =>
          prev
            ? {
                ...prev,
                score: data.totalScore ?? prev.score,
                streak: nextStreak,
                bestStreak: data.bestStreak ?? prev.bestStreak,
                correctCount: data.correctCount ?? prev.correctCount,
                currentIndex: data.currentIndex ?? prev.currentIndex + 1,
                finished: Boolean(data.isFinished),
              }
            : prev
        );

        if (Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }

        if (data.isFinished) {
          playGameSound("finish", mutedRef.current);
        } else if (isCorrect) {
          playGameSound(
            nextStreak >= 3 ? "streak" : "correct",
            mutedRef.current
          );
        } else {
          playGameSound("wrong", mutedRef.current);
        }

        setFeedback({
          isCorrect,
          timedOut: Boolean(data.timedOut),
          correctAnswers: data.correctAnswers ?? [],
          completedText: data.completedText ?? currentQuestion.template,
          explanationMarkdown: data.explanationMarkdown ?? "",
          earnedPoints: data.earnedPoints ?? 0,
          isFinished: Boolean(data.isFinished),
        });
        setPhase("FEEDBACK");
      } catch {
        submittedQuestionIdRef.current = null;
        setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
      } finally {
        setBusy(false);
      }
    },
    [participant, currentQuestion, slotWordIndices, pinCode]
  );

  useEffect(() => {
    submitAnswerRef.current = submitAnswer;
  }, [submitAnswer]);

  // Đồng hồ đếm ngược (không reset interval khi học sinh bấm chọn/gỡ thẻ từ)
  useEffect(() => {
    if (phase !== "PLAYING" || !currentQuestion) return;

    const timer = setInterval(() => {
      const remainingMs = deadlineMsRef.current - Date.now();
      const nextSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setSecondsLeft(nextSec);

      if (nextSec > 0 && nextSec <= 5 && nextSec !== lastTickSecRef.current) {
        lastTickSecRef.current = nextSec;
        playGameSound("tick", mutedRef.current);
      }

      if (remainingMs <= 0) {
        clearInterval(timer);
        void submitAnswerRef.current(true);
      }
    }, 200);

    return () => clearInterval(timer);
  }, [phase, currentQuestion]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2) {
      setError("Tên hiển thị cần dài tối thiểu 2 ký tự.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/game/${pinCode}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: trimmed, avatar }),
      });
      const data = (await res.json()) as {
        error?: string;
        participant?: PoemParticipantState;
        currentPoemQuestion?: PublicPoemFillQuestion | null;
        remainingSeconds?: number;
      };

      if (!res.ok || !data.participant) {
        setError(data.error ?? "Không thể tham gia phòng Điền thơ.");
        return;
      }

      try {
        window.sessionStorage.setItem(storageKey, data.participant.playerToken);
      } catch {
        // ignore
      }
      setParticipant(data.participant);
      if (data.currentPoemQuestion) {
        enterPlayingQuestion(
          data.currentPoemQuestion,
          data.remainingSeconds ?? effectiveSeconds
        );
      } else {
        setPhase("FINISHED");
      }
    } catch {
      setError("Lỗi mạng khi vào phòng chơi.");
    } finally {
      setBusy(false);
    }
  }

  async function handleNextQuestion() {
    if (!participant) return;
    if (feedback?.isFinished) {
      setPhase("FINISHED");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/game/${pinCode}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerToken: participant.playerToken }),
      });
      const data = (await res.json()) as {
        error?: string;
        participant?: PoemParticipantState;
        currentPoemQuestion?: PublicPoemFillQuestion | null;
        remainingSeconds?: number;
        roomClosed?: boolean;
        leaderboard?: LeaderboardEntry[];
      };

      if (!res.ok) {
        setError(data.error ?? "Không thể tải câu thơ tiếp theo.");
        return;
      }

      if (data.participant) setParticipant(data.participant);
      if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);

      if (data.participant?.finished || data.roomClosed) {
        setRoomClosedNotice(Boolean(data.roomClosed));
        setPhase("FINISHED");
      } else if (data.currentPoemQuestion) {
        enterPlayingQuestion(
          data.currentPoemQuestion,
          data.remainingSeconds ?? effectiveSeconds
        );
      } else {
        setPhase("FINISHED");
      }
    } catch {
      setError("Lỗi mạng khi chuyển câu tiếp theo.");
    } finally {
      setBusy(false);
    }
  }

  function handleSelectBankWord(wordIndex: number) {
    if (busy || phase !== "PLAYING") return;
    if (slotWordIndices.includes(wordIndex)) return;
    const emptySlot = slotWordIndices.findIndex((v) => v === null);
    if (emptySlot === -1) return;
    setError(null);
    setSlotWordIndices((prev) => {
      const next = [...prev];
      next[emptySlot] = wordIndex;
      return next;
    });
  }

  function handleClearSlot(slotIdx: number) {
    if (busy || phase !== "PLAYING") return;
    setSlotWordIndices((prev) => {
      const next = [...prev];
      next[slotIdx] = null;
      return next;
    });
  }

  function handleResetSlots() {
    if (busy || phase !== "PLAYING" || !currentQuestion) return;
    setSlotWordIndices(
      Array.from({ length: currentQuestion.blankCount }, () => null)
    );
  }

  const templateSegments = useMemo(() => {
    if (!currentQuestion) return [];
    return currentQuestion.template.split(/_{2,}/g);
  }, [currentQuestion]);

  const allSlotsFilled =
    slotWordIndices.length > 0 && slotWordIndices.every((v) => v !== null);

  const progressPct = Math.min(
    100,
    Math.max(0, (secondsLeft / effectiveSeconds) * 100)
  );

  if (phase === "CHECKING") {
    return (
      <div className="editorial-card mx-auto flex max-w-lg flex-col items-center justify-center rounded-3xl p-10 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#8F2D22]" />
        <p className="mt-3 text-sm font-medium text-[#57534E]">
          Đang kết nối phòng Điền thơ...
        </p>
      </div>
    );
  }

  // ===== MÀN HÌNH VÀO PHÒNG =====
  if (phase === "JOIN") {
    return (
      <div className="space-y-6">
        <section className="editorial-card mx-auto max-w-xl overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#244F44] via-[#B8925A] to-[#8F2D22]" />
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#244F44]/10 px-3 py-1 text-xs font-bold text-[#244F44]">
                <Feather className="h-3.5 w-3.5" />
                Điền thơ / Nối vế
              </span>
              <span className="rounded-full border border-[#E2D7C5] bg-[#FAF6EE] px-3 py-1 font-mono text-xs font-bold text-[#8F2D22]">
                PIN {pinCode}
              </span>
            </div>

            <h1 className="font-display mt-3 break-words text-2xl font-bold text-[#1C1917] sm:text-3xl">
              {roomTitle}
            </h1>
            <p className="mt-1.5 text-sm text-[#57534E]">
              {totalQuestions} câu thơ • {effectiveSeconds} giây/câu — Chạm thẻ từ
              để ghép đúng nguyên văn câu thơ, câu danh ngôn Ngữ văn.
            </p>

            {roomClosedNotice ? (
              <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                Phòng chơi này hiện đã đóng. Bạn vẫn có thể xem bảng xếp hạng bên
                dưới.
              </div>
            ) : (
              <form onSubmit={handleJoin} className="mt-6 space-y-5">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#57534E]">
                    Tên hiển thị của em
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="VD: Minh Anh 9A..."
                    maxLength={25}
                    required
                    className="w-full rounded-xl border border-[#DDD3C1] bg-[#FFFDF9] px-4 py-3 text-base text-[#1C1917] focus:border-[#244F44] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#57534E]">
                    Chọn biểu tượng
                  </span>
                  <div className="grid grid-cols-6 gap-2">
                    {GAME_AVATARS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setAvatar(item)}
                        className={`flex min-h-[44px] items-center justify-center rounded-xl border text-xl transition-all ${
                          avatar === item
                            ? "scale-105 border-[#244F44] bg-[#244F44]/10 shadow-sm"
                            : "border-[#E5DCCB] bg-[#FAF6EE] hover:border-[#B8925A]"
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#244F44] px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1B3C33] disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Bắt đầu ghép thơ
                </button>
              </form>
            )}
          </div>
        </section>

        {leaderboard.length > 0 && (
          <PoemLeaderboardCard
            entries={leaderboard}
            myId={participant?.id ?? null}
            refreshing={refreshingBoard}
            onRefresh={refreshLeaderboard}
          />
        )}
      </div>
    );
  }

  // ===== MÀN HÌNH ĐANG CHƠI & PHẢN HỒI =====
  if ((phase === "PLAYING" || phase === "FEEDBACK") && participant && currentQuestion) {
    const usedBankIndices = new Set(
      slotWordIndices.filter((v): v is number => v !== null)
    );

    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {/* Thanh HUD */}
        <div className="editorial-card rounded-2xl p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAF6EE] text-xl">
                {participant.avatar}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#1C1917]">
                  {participant.nickname}
                </p>
                <p className="text-xs text-[#57534E]">
                  Câu {currentQuestion.index + 1}/{currentQuestion.total}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF5EA] px-3 py-1 text-xs font-bold text-[#8F2D22]">
                <Trophy className="h-3.5 w-3.5" />
                {participant.score.toLocaleString("vi-VN")} đ
              </span>

              {participant.streak > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                  <Flame className="h-3.5 w-3.5" />
                  {participant.streak}
                </span>
              )}

              {phase === "PLAYING" && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                    secondsLeft <= 5
                      ? "bg-red-100 text-red-700"
                      : "bg-[#244F44]/10 text-[#244F44]"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {secondsLeft}s
                </span>
              )}

              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5DCCB] bg-[#FAF6EE] text-[#57534E] hover:text-[#1C1917]"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {phase === "PLAYING" && (
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  secondsLeft <= 5 ? "bg-red-600" : "bg-[#244F44]"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Khung câu thơ & chỗ trống */}
        <section className="editorial-card rounded-3xl p-5 sm:p-7">
          <p className="text-xs font-bold uppercase tracking-wider text-[#244F44]">
            {currentQuestion.prompt}
          </p>

          <div className="mt-4 rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-4 sm:p-6">
            <div className="font-display whitespace-pre-line break-words text-lg leading-loose text-[#1C1917] sm:text-xl sm:leading-loose">
              {templateSegments.map((segment, segIdx) => {
                const isLast = segIdx === templateSegments.length - 1;
                const chosenIdx = slotWordIndices[segIdx];
                const chosenWord =
                  chosenIdx !== null && chosenIdx !== undefined
                    ? currentQuestion.wordBank[chosenIdx]
                    : null;

                return (
                  <Fragment key={segIdx}>
                    <span>{segment}</span>
                    {!isLast && (
                      <button
                        type="button"
                        disabled={phase !== "PLAYING" || chosenWord === null}
                        onClick={() => handleClearSlot(segIdx)}
                        title={
                          chosenWord
                            ? "Chạm để bỏ từ này ra khỏi ô trống"
                            : "Chạm thẻ từ bên dưới để điền vào ô này"
                        }
                        className={`mx-1 my-0.5 inline-flex min-h-[36px] min-w-[76px] max-w-full items-center justify-center rounded-xl border-2 px-3 py-1 align-middle font-sans text-sm font-bold transition-all sm:text-base ${
                          chosenWord
                            ? "border-[#8F2D22] bg-[#8F2D22] text-white shadow-sm hover:bg-[#732219]"
                            : "border-dashed border-[#B8925A] bg-white/80 text-[#9A6B2F]"
                        }`}
                      >
                        <span className="break-words">
                          {chosenWord ?? `Ô ${segIdx + 1}`}
                        </span>
                      </button>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </div>

          {/* Ngân hàng từ (khi đang chơi) */}
          {phase === "PLAYING" && (
            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#57534E]">
                  Chạm từ theo thứ tự để lấp {currentQuestion.blankCount} ô
                  trống (chạm lại ô đã điền để gỡ):
                </span>
                {slotWordIndices.some((v) => v !== null) && (
                  <button
                    type="button"
                    onClick={handleResetSlots}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E5DCCB] px-2.5 py-1 text-xs font-semibold text-[#57534E] hover:bg-[#FAF6EE]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Chọn lại
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2.5">
                {currentQuestion.wordBank.map((word, idx) => {
                  const used = usedBankIndices.has(idx);
                  return (
                    <button
                      key={`${idx}-${word}`}
                      type="button"
                      disabled={used || busy}
                      onClick={() => handleSelectBankWord(idx)}
                      className={`min-h-[44px] max-w-full break-words rounded-2xl border px-4 py-2 text-left text-sm font-semibold transition-all sm:text-base ${
                        used
                          ? "cursor-default border-dashed border-[#DFD5C3] bg-[#F5EFE3] text-[#B8AFA3]"
                          : "border-[#D7CBB6] bg-[#FFFDF9] text-[#1C1917] shadow-xs hover:-translate-y-0.5 hover:border-[#244F44] hover:bg-[#244F44]/5 active:translate-y-0"
                      }`}
                    >
                      {word}
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  disabled={!allSlotsFilled || busy}
                  onClick={() => void submitAnswer(false)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8F2D22] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#732219] disabled:opacity-50 sm:w-auto"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Kiểm tra đáp án
                </button>
              </div>
            </div>
          )}

          {/* Phản hồi sau khi nộp câu thơ */}
          {phase === "FEEDBACK" && feedback && (
            <div className="mt-5 space-y-4">
              <div
                className={`rounded-2xl border p-4 ${
                  feedback.isCorrect
                    ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                    : "border-red-200 bg-red-50 text-red-950"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    {feedback.isCorrect ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-700" />
                    )}
                    <span>
                      {feedback.isCorrect
                        ? "Chính xác tuyệt đối!"
                        : feedback.timedOut
                          ? "Hết thời gian suy nghĩ!"
                          : "Chưa khớp nguyên văn rồi!"}
                    </span>
                  </div>
                  {feedback.earnedPoints > 0 && (
                    <span className="rounded-full bg-emerald-700 px-3 py-0.5 text-xs font-bold text-white">
                      +{feedback.earnedPoints} điểm
                    </span>
                  )}
                </div>

                <div className="mt-3 rounded-xl border border-black/10 bg-white/80 p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                    Nguyên văn chuẩn xác:
                  </p>
                  <p className="font-display mt-1 whitespace-pre-line break-words text-base font-semibold text-[#1C1917] sm:text-lg">
                    {feedback.completedText}
                  </p>
                  {feedback.correctAnswers.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {feedback.correctAnswers.map((ans, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg bg-[#244F44]/10 px-2.5 py-0.5 text-xs font-bold text-[#244F44]"
                        >
                          Ô {idx + 1}: {ans}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {feedback.explanationMarkdown && (
                  <p className="mt-3 text-xs leading-relaxed text-[#3A332C] sm:text-sm">
                    <strong>Ghi chú:</strong> {feedback.explanationMarkdown}
                  </p>
                )}
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleNextQuestion()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#244F44] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#1B3C33] disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    {feedback.isFinished ? "Xem bảng vàng" : "Câu thơ tiếp theo"}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  // ===== MÀN HÌNH HOÀN THÀNH =====
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="editorial-card overflow-hidden rounded-3xl">
        <div className="h-1.5 bg-gradient-to-r from-[#244F44] via-[#B8925A] to-[#8F2D22]" />
        <div className="p-6 text-center sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF5EA] text-3xl">
            {participant?.avatar ?? "🪶"}
          </div>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
            {roomClosedNotice && !participant?.finished
              ? "Phòng Điền thơ đã kết thúc"
              : "Hoàn thành thử thách Điền thơ!"}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">{roomTitle}</p>

          {participant && (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#57534E]">Tổng điểm</p>
                <p className="font-display mt-1 text-2xl font-bold text-[#8F2D22]">
                  {participant.score.toLocaleString("vi-VN")}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#57534E]">
                  Ghép chuẩn xác
                </p>
                <p className="font-display mt-1 text-2xl font-bold text-[#244F44]">
                  {participant.correctCount}/{totalQuestions}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#57534E]">
                  Chuỗi đúng dài nhất
                </p>
                <p className="font-display mt-1 text-2xl font-bold text-[#9A6B2F]">
                  {participant.bestStreak}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/choi"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#DDD3C1] bg-[#FFFDF9] px-5 py-2.5 text-sm font-semibold text-[#1C1917] hover:bg-[#FAF6EE]"
            >
              Về Trung tâm Trò chơi
            </Link>
          </div>
        </div>
      </section>

      <PoemLeaderboardCard
        entries={leaderboard}
        myId={participant?.id ?? null}
        refreshing={refreshingBoard}
        onRefresh={refreshLeaderboard}
      />
    </div>
  );
}

function PoemLeaderboardCard({
  entries,
  myId,
  refreshing,
  onRefresh,
}: {
  entries: LeaderboardEntry[];
  myId: string | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <section className="editorial-card rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#9A6B2F]" />
          <h2 className="font-display text-lg font-bold text-[#1C1917]">
            Bảng vàng Điền thơ
          </h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5DCCB] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#57534E] hover:text-[#1C1917]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Làm mới
        </button>
      </div>

      {entries.length === 0 ? (
        <p className="mt-4 text-center text-sm text-[#57534E]">
          Chưa có học sinh nào hoàn thành lượt chơi.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {entries.map((entry, idx) => {
            const isMe = entry.id === myId;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${
                  isMe
                    ? "border-[#244F44] bg-[#244F44]/8"
                    : "border-[#ECE3D3] bg-[#FFFDF9]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      idx === 0
                        ? "bg-amber-400 text-amber-950"
                        : idx === 1
                          ? "bg-stone-300 text-stone-800"
                          : idx === 2
                            ? "bg-amber-700/80 text-white"
                            : "bg-[#FAF6EE] text-[#57534E]"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="shrink-0 text-lg">{entry.avatar}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#1C1917]">
                      {entry.nickname}
                      {isMe && (
                        <span className="ml-1.5 text-xs font-semibold text-[#244F44]">
                          (Bạn)
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      Đúng {entry.correctCount} câu
                      {entry.bestStreak > 1
                        ? ` • Chuỗi ${entry.bestStreak}`
                        : ""}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-sm font-bold text-[#8F2D22]">
                  {entry.score.toLocaleString("vi-VN")} đ
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
