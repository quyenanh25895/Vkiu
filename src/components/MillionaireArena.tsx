"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Crown,
  Loader2,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Split,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import {
  GAME_AVATARS,
  type LeaderboardEntry,
  type PublicGameQuestion,
} from "@/lib/game";
import type {
  MillionaireLifelines,
  MillionaireRung,
  PublicMillionaireState,
} from "@/lib/game-millionaire";
import { playGameSound } from "@/lib/game-sound";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";

interface MillionaireParticipantState {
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

interface MillionaireFeedbackState {
  selectedOption: string;
  isCorrect: boolean;
  timedOut: boolean;
  correctOption: string;
  explanationMarkdown: string;
  earnedPoints: number;
  totalScore: number;
  safeScoreLocked: number;
  stoppedByWrong: boolean;
  isFinished: boolean;
}

interface MillionaireArenaProps {
  pinCode: string;
  roomTitle: string;
  roomStatus: string;
  secondsPerQuestion: number;
  totalQuestions: number;
  defaultNickname: string;
  initialLeaderboard: LeaderboardEntry[];
}

export function MillionaireArena({
  pinCode,
  roomTitle,
  roomStatus,
  secondsPerQuestion,
  totalQuestions,
  defaultNickname,
  initialLeaderboard,
}: MillionaireArenaProps) {
  const storageKey = `quizznv_game_token_${pinCode}`;
  const effectiveSeconds = secondsPerQuestion > 0 ? secondsPerQuestion : 30;

  const [phase, setPhase] = useState<
    "CHECKING" | "JOIN" | "PLAYING" | "FEEDBACK" | "FINISHED"
  >("CHECKING");
  const [nickname, setNickname] = useState(defaultNickname);
  const [avatar, setAvatar] = useState<string>(GAME_AVATARS[7] ?? GAME_AVATARS[0]);
  const [participant, setParticipant] =
    useState<MillionaireParticipantState | null>(null);
  const [currentQuestion, setCurrentQuestion] =
    useState<PublicGameQuestion | null>(null);
  const [millionaireState, setMillionaireState] =
    useState<PublicMillionaireState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(effectiveSeconds);
  const [feedback, setFeedback] = useState<MillionaireFeedbackState | null>(
    null
  );
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);
  const [roomClosedNotice, setRoomClosedNotice] = useState(
    roomStatus !== "OPEN"
  );
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lifelineBusy, setLifelineBusy] = useState<
    null | "50_50" | "ASK_AI" | "SKIP"
  >(null);
  const [needsNextRetry, setNeedsNextRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshingBoard, setRefreshingBoard] = useState(false);

  const submittedQuestionIdRef = useRef<string | null>(null);
  const deadlineMsRef = useRef<number>(0);
  const lastTickSecRef = useRef<number>(-1);
  const mutedRef = useRef<boolean>(false);
  const lifelineBusyRef = useRef<null | "50_50" | "ASK_AI" | "SKIP">(null);
  const phaseRef = useRef(phase);
  const submitAnswerRef = useRef<
    (opt: "A" | "B" | "C" | "D" | "TIMEOUT") => Promise<void>
  >(async () => {});

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    lifelineBusyRef.current = lifelineBusy;
  }, [lifelineBusy]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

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
    (
      question: PublicGameQuestion,
      remainingSec: number,
      state?: PublicMillionaireState
    ) => {
      submittedQuestionIdRef.current = null;
      const safeRemaining = Math.max(0, remainingSec);
      deadlineMsRef.current = Date.now() + safeRemaining * 1000;
      lastTickSecRef.current = safeRemaining;
      setFeedback(null);
      setCurrentQuestion(question);
      if (state) setMillionaireState(state);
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

  // Khôi phục phiên nếu F5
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
          participant: MillionaireParticipantState;
          currentQuestion?: PublicGameQuestion | null;
          millionaireState?: PublicMillionaireState;
          remainingSeconds?: number;
          roomClosed?: boolean;
          leaderboard?: LeaderboardEntry[];
        };
        if (cancelled) return;
        setParticipant(data.participant);
        if (data.millionaireState) {
          setMillionaireState(data.millionaireState);
        }
        if (Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }
        if (data.participant.finished || data.roomClosed) {
          setRoomClosedNotice(Boolean(data.roomClosed));
          setPhase("FINISHED");
        } else if (data.currentQuestion) {
          enterPlayingQuestion(
            data.currentQuestion,
            data.remainingSeconds ?? effectiveSeconds,
            data.millionaireState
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
    async (selectedOption: "A" | "B" | "C" | "D" | "TIMEOUT") => {
      if (!participant || !currentQuestion) return;
      if (submittedQuestionIdRef.current === currentQuestion.id) return;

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
            selectedOption,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          isCorrect?: boolean;
          timedOut?: boolean;
          correctOption?: string;
          explanationMarkdown?: string;
          earnedPoints?: number;
          totalScore?: number;
          safeScoreLocked?: number;
          stoppedByWrong?: boolean;
          streak?: number;
          bestStreak?: number;
          correctCount?: number;
          currentIndex?: number;
          isFinished?: boolean;
          leaderboard?: LeaderboardEntry[];
        };

        if (!res.ok) {
          submittedQuestionIdRef.current = null;
          setError(data.error ?? "Không thể gửi câu trả lời.");
          return;
        }

        const isCorrect = Boolean(data.isCorrect);
        const totalScore = data.totalScore ?? participant.score;
        const stoppedByWrong = Boolean(data.stoppedByWrong);
        const safeScoreLocked = data.safeScoreLocked ?? 0;

        setParticipant((prev) =>
          prev
            ? {
                ...prev,
                score: totalScore,
                streak: data.streak ?? 0,
                bestStreak: data.bestStreak ?? prev.bestStreak,
                correctCount: data.correctCount ?? prev.correctCount,
                currentIndex: data.currentIndex ?? prev.currentIndex,
                finished: Boolean(data.isFinished),
              }
            : prev
        );

        setMillionaireState((prev) =>
          prev
            ? {
                ...prev,
                stoppedByWrong,
                safeScoreLocked,
              }
            : prev
        );

        if (Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }

        if (data.isFinished && isCorrect) {
          playGameSound("finish", mutedRef.current);
        } else if (isCorrect) {
          playGameSound("streak", mutedRef.current);
        } else {
          playGameSound("wrong", mutedRef.current);
        }

        setFeedback({
          selectedOption,
          isCorrect,
          timedOut: Boolean(data.timedOut),
          correctOption: data.correctOption ?? "",
          explanationMarkdown: data.explanationMarkdown ?? "",
          earnedPoints: data.earnedPoints ?? 0,
          totalScore,
          safeScoreLocked,
          stoppedByWrong,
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
    [participant, currentQuestion, pinCode]
  );

  useEffect(() => {
    submitAnswerRef.current = submitAnswer;
  }, [submitAnswer]);

  // Đồng hồ đếm ngược (chờ lifeline đang gọi hoàn tất để tránh xung đột với auto-timeout)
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

      if (remainingMs <= 0 && lifelineBusyRef.current === null) {
        clearInterval(timer);
        void submitAnswerRef.current("TIMEOUT");
      }
    }, 200);

    return () => clearInterval(timer);
  }, [phase, currentQuestion]);

  const loadNextQuestion = useCallback(
    async (token: string) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/game/${pinCode}/join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerToken: token }),
        });
        const data = (await res.json()) as {
          error?: string;
          participant?: MillionaireParticipantState;
          currentQuestion?: PublicGameQuestion | null;
          millionaireState?: PublicMillionaireState;
          remainingSeconds?: number;
          roomClosed?: boolean;
          leaderboard?: LeaderboardEntry[];
        };

        if (!res.ok) {
          setError(data.error ?? "Không thể tải bậc câu hỏi tiếp theo.");
          return false;
        }

        setNeedsNextRetry(false);
        if (data.participant) setParticipant(data.participant);
        if (data.millionaireState) setMillionaireState(data.millionaireState);
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);

        if (data.participant?.finished || data.roomClosed) {
          setRoomClosedNotice(Boolean(data.roomClosed));
          setPhase("FINISHED");
        } else if (data.currentQuestion) {
          enterPlayingQuestion(
            data.currentQuestion,
            data.remainingSeconds ?? effectiveSeconds,
            data.millionaireState
          );
        } else {
          setPhase("FINISHED");
        }
        return true;
      } catch {
        setError("Lỗi mạng khi chuyển sang bậc câu hỏi kế tiếp.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [pinCode, effectiveSeconds, enterPlayingQuestion]
  );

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
        participant?: MillionaireParticipantState;
        currentQuestion?: PublicGameQuestion | null;
        millionaireState?: PublicMillionaireState;
        remainingSeconds?: number;
      };

      if (!res.ok || !data.participant) {
        setError(data.error ?? "Không thể vào ghế nóng Triệu phú.");
        return;
      }

      try {
        window.sessionStorage.setItem(storageKey, data.participant.playerToken);
      } catch {
        // ignore
      }
      setParticipant(data.participant);
      if (data.millionaireState) setMillionaireState(data.millionaireState);
      if (data.currentQuestion) {
        enterPlayingQuestion(
          data.currentQuestion,
          data.remainingSeconds ?? effectiveSeconds,
          data.millionaireState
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

  async function handleUseLifeline(type: "50_50" | "ASK_AI" | "SKIP") {
    if (!participant || !currentQuestion || phase !== "PLAYING") return;
    if (busy || lifelineBusy) return;

    setLifelineBusy(type);
    setError(null);
    try {
      const res = await fetch(`/api/game/${pinCode}/lifeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerToken: participant.playerToken,
          questionId: currentQuestion.id,
          type,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        type?: "50_50" | "ASK_AI" | "SKIP";
        eliminatedOptions?: Array<"A" | "B" | "C" | "D">;
        aiHint?: string;
        lifelines?: MillionaireLifelines;
        totalScore?: number;
        correctCount?: number;
        currentIndex?: number;
        isFinished?: boolean;
        leaderboard?: LeaderboardEntry[];
      };

      if (!res.ok) {
        setError(data.error ?? "Không thể dùng quyền trợ giúp này.");
        return;
      }

      if (type === "50_50") {
        if (phaseRef.current === "PLAYING") {
          playGameSound("correct", mutedRef.current);
        }
        setMillionaireState((prev) =>
          prev
            ? {
                ...prev,
                lifelines: data.lifelines ?? {
                  ...prev.lifelines,
                  fiftyFiftyUsed: true,
                },
                eliminatedOptions: data.eliminatedOptions ?? [],
              }
            : prev
        );
      } else if (type === "ASK_AI") {
        if (phaseRef.current === "PLAYING") {
          playGameSound("correct", mutedRef.current);
        }
        setMillionaireState((prev) =>
          prev
            ? {
                ...prev,
                lifelines: data.lifelines ?? {
                  ...prev.lifelines,
                  askAiUsed: true,
                },
                aiHint: data.aiHint ?? null,
              }
            : prev
        );
      } else if (type === "SKIP") {
        submittedQuestionIdRef.current = currentQuestion.id;
        playGameSound(
          data.isFinished ? "finish" : "streak",
          mutedRef.current
        );
        setParticipant((prev) =>
          prev
            ? {
                ...prev,
                score: data.totalScore ?? prev.score,
                correctCount: data.correctCount ?? prev.correctCount + 1,
                currentIndex: data.currentIndex ?? prev.currentIndex + 1,
                finished: Boolean(data.isFinished),
              }
            : prev
        );
        setMillionaireState((prev) =>
          prev
            ? {
                ...prev,
                lifelines: data.lifelines ?? {
                  ...prev.lifelines,
                  skipUsed: true,
                },
                eliminatedOptions: [],
                aiHint: null,
              }
            : prev
        );
        if (Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }
        if (data.isFinished) {
          setPhase("FINISHED");
        } else {
          const loaded = await loadNextQuestion(participant.playerToken);
          if (!loaded) {
            setNeedsNextRetry(true);
          }
        }
      }
    } catch {
      setError("Lỗi mạng khi gọi quyền trợ giúp.");
    } finally {
      setLifelineBusy(null);
    }
  }

  const ladder: MillionaireRung[] = millionaireState?.ladder ?? [];
  const lifelines = millionaireState?.lifelines ?? {
    fiftyFiftyUsed: false,
    askAiUsed: false,
    skipUsed: false,
  };
  const eliminatedSet = new Set(millionaireState?.eliminatedOptions ?? []);
  const currentRung =
    currentQuestion && ladder[currentQuestion.index]
      ? ladder[currentQuestion.index]
      : null;

  const progressPct = Math.min(
    100,
    Math.max(0, (secondsLeft / effectiveSeconds) * 100)
  );

  if (phase === "CHECKING") {
    return (
      <div className="editorial-card mx-auto flex max-w-lg flex-col items-center justify-center rounded-3xl p-10 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#9A6B2F]" />
        <p className="mt-3 text-sm font-medium text-[#57534E]">
          Đang kết nối ghế nóng Triệu phú Văn học...
        </p>
      </div>
    );
  }

  // ===== MÀN HÌNH VÀO PHÒNG =====
  if (phase === "JOIN") {
    return (
      <div className="space-y-6">
        <section className="editorial-card mx-auto max-w-xl overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#9A6B2F] via-[#E5B95C] to-[#8F2D22]" />
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9A6B2F]/15 px-3 py-1 text-xs font-bold text-[#9A6B2F]">
                <Crown className="h-3.5 w-3.5" />
                Ai là Triệu phú Văn học
              </span>
              <span className="rounded-full border border-[#E2D7C5] bg-[#FAF6EE] px-3 py-1 font-mono text-xs font-bold text-[#8F2D22]">
                PIN {pinCode}
              </span>
            </div>

            <h1 className="font-display mt-3 break-words text-2xl font-bold text-[#1C1917] sm:text-3xl">
              {roomTitle}
            </h1>
            <p className="mt-1.5 text-sm text-[#57534E]">
              {totalQuestions} bậc điểm • {effectiveSeconds} giây/câu — Leo thang
              điểm với <strong>Mốc an toàn</strong> và{" "}
              <strong>3 quyền trợ giúp</strong> (50:50, Hỏi cô AI, Vượt câu an
              toàn). Trả lời sai sẽ dừng ngay tại mốc an toàn!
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
                    Tên thí sinh ngồi ghế nóng
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="VD: Hoàng Nam 12A..."
                    maxLength={25}
                    required
                    className="w-full rounded-xl border border-[#DDD3C1] bg-[#FFFDF9] px-4 py-3 text-base text-[#1C1917] focus:border-[#9A6B2F] focus:outline-none"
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
                            ? "scale-105 border-[#9A6B2F] bg-[#9A6B2F]/15 shadow-sm"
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
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8F2D22] px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#732219] disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Crown className="h-4 w-4" />
                  )}
                  Lên ghế nóng Triệu phú
                </button>
              </form>
            )}
          </div>
        </section>

        {leaderboard.length > 0 && (
          <MillionaireLeaderboardCard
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
  if (
    (phase === "PLAYING" || phase === "FEEDBACK") &&
    participant &&
    currentQuestion
  ) {
    const options = [
      { key: "A" as const, text: currentQuestion.optionA },
      { key: "B" as const, text: currentQuestion.optionB },
      { key: "C" as const, text: currentQuestion.optionC },
      { key: "D" as const, text: currentQuestion.optionD },
    ].filter((o) => o.text.trim().length > 0);

    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
        {/* Cột chính */}
        <div className="min-w-0 space-y-4">
          {/* HUD */}
          <div className="editorial-card rounded-2xl p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FAF5EA] text-xl">
                  {participant.avatar}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#1C1917]">
                    {participant.nickname}
                  </p>
                  <p className="text-xs text-[#57534E]">
                    Bậc {currentQuestion.index + 1}/{currentQuestion.total}
                    {currentRung && (
                      <span className="ml-1.5 font-semibold text-[#9A6B2F]">
                        • Mức {currentRung.points.toLocaleString("vi-VN")} đ
                        {currentRung.isSafeMilestone ? " ★ Mốc an toàn" : ""}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF5EA] px-3 py-1 text-xs font-bold text-[#8F2D22]">
                  <Trophy className="h-3.5 w-3.5" />
                  {participant.score.toLocaleString("vi-VN")} đ
                </span>

                {phase === "PLAYING" && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                      secondsLeft <= 5
                        ? "bg-red-100 text-red-700"
                        : "bg-[#9A6B2F]/15 text-[#7A5221]"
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
                    secondsLeft <= 5 ? "bg-red-600" : "bg-[#9A6B2F]"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>

          {/* 3 Quyền trợ giúp */}
          {phase === "PLAYING" && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={
                  lifelines.fiftyFiftyUsed || busy || lifelineBusy !== null
                }
                onClick={() => void handleUseLifeline("50_50")}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-2 text-center transition-all sm:flex-row sm:gap-1.5 ${
                  lifelines.fiftyFiftyUsed
                    ? "cursor-not-allowed border-[#E5DCCB] bg-[#F5EFE3] text-[#A8A095] line-through"
                    : "border-[#9A6B2F]/40 bg-[#FAF5EA] text-[#7A5221] hover:border-[#9A6B2F] hover:bg-[#F3E7CC]"
                }`}
              >
                {lifelineBusy === "50_50" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Split className="h-4 w-4 shrink-0" />
                )}
                <span className="text-xs font-bold">50:50</span>
              </button>

              <button
                type="button"
                disabled={lifelines.askAiUsed || busy || lifelineBusy !== null}
                onClick={() => void handleUseLifeline("ASK_AI")}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-2 text-center transition-all sm:flex-row sm:gap-1.5 ${
                  lifelines.askAiUsed
                    ? "cursor-not-allowed border-[#E5DCCB] bg-[#F5EFE3] text-[#A8A095] line-through"
                    : "border-[#244F44]/40 bg-[#EFF6F3] text-[#244F44] hover:border-[#244F44] hover:bg-[#E1EFEA]"
                }`}
              >
                {lifelineBusy === "ASK_AI" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bot className="h-4 w-4 shrink-0" />
                )}
                <span className="text-xs font-bold">Hỏi cô AI</span>
              </button>

              <button
                type="button"
                disabled={
                  lifelines.skipUsed ||
                  currentQuestion.index >= currentQuestion.total - 1 ||
                  busy ||
                  lifelineBusy !== null
                }
                title={
                  currentQuestion.index >= currentQuestion.total - 1
                    ? "Câu cuối cùng (đỉnh Triệu phú) không được dùng quyền Vượt câu"
                    : "Vượt qua câu hiện tại an toàn"
                }
                onClick={() => void handleUseLifeline("SKIP")}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-2 text-center transition-all sm:flex-row sm:gap-1.5 ${
                  lifelines.skipUsed ||
                  currentQuestion.index >= currentQuestion.total - 1
                    ? "cursor-not-allowed border-[#E5DCCB] bg-[#F5EFE3] text-[#A8A095] line-through"
                    : "border-[#8F2D22]/40 bg-[#FDF3F2] text-[#8F2D22] hover:border-[#8F2D22] hover:bg-[#F9E4E1]"
                }`}
              >
                {lifelineBusy === "SKIP" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <SkipForward className="h-4 w-4 shrink-0" />
                )}
                <span className="text-xs font-bold">Vượt câu</span>
              </button>
            </div>
          )}

          {/* Khung câu hỏi */}
          <section className="editorial-card rounded-3xl p-5 sm:p-6">
            {currentQuestion.sectionTitle && (
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9A6B2F]">
                {currentQuestion.sectionTitle}
              </p>
            )}
            {currentQuestion.sectionPassage && (
              <div className="mb-4 rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3.5 text-sm leading-relaxed text-[#3A332C]">
                <MarkdownRenderer content={currentQuestion.sectionPassage} />
              </div>
            )}

            <div className="font-display break-words text-lg font-bold leading-relaxed text-[#1C1917] sm:text-xl">
              <MarkdownRenderer content={currentQuestion.contentMarkdown} />
            </div>

            {currentQuestion.imageUrl && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentQuestion.imageUrl}
                  alt="Hình ảnh minh họa câu hỏi"
                  className="mx-auto max-h-64 w-auto object-contain"
                />
              </div>
            )}

            {/* Gợi ý của Cô AI nếu đã kích hoạt trên câu này */}
            {millionaireState?.aiHint && (
              <div className="mt-4 rounded-2xl border border-[#244F44]/30 bg-[#EFF6F3] p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#244F44]">
                  <Sparkles className="h-4 w-4" />
                  Gợi ý tư duy từ Cô AI
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#1F3A32]">
                  {millionaireState.aiHint}
                </p>
              </div>
            )}

            {error && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                <span>{error}</span>
                {needsNextRetry && participant && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void loadNextQuestion(participant.playerToken)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#8F2D22] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#732219]"
                  >
                    Tải bậc tiếp theo
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* 4 Phương án trả lời */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {options.map((opt) => {
                const isEliminated = eliminatedSet.has(opt.key);
                const isCorrectHighlight =
                  phase === "FEEDBACK" && feedback?.correctOption === opt.key;
                const isWrongSelected =
                  phase === "FEEDBACK" &&
                  feedback?.selectedOption === opt.key &&
                  !feedback.isCorrect;

                let btnStyle =
                  "border-[#DDD3C1] bg-[#FFFDF9] text-[#1C1917] hover:border-[#9A6B2F] hover:bg-[#FAF5EA]";
                if (isEliminated) {
                  btnStyle =
                    "cursor-not-allowed border-dashed border-[#E5DCCB] bg-[#F5EFE3]/70 text-[#B4ABA0] opacity-55";
                } else if (isCorrectHighlight) {
                  btnStyle =
                    "border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/30";
                } else if (isWrongSelected) {
                  btnStyle =
                    "border-red-600 bg-red-50 text-red-950 ring-2 ring-red-500/30";
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={
                      phase !== "PLAYING" ||
                      busy ||
                      lifelineBusy !== null ||
                      isEliminated
                    }
                    onClick={() => void submitAnswer(opt.key)}
                    className={`flex min-h-[56px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${btnStyle}`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                        isEliminated
                          ? "bg-[#E5DCCB] text-[#9A9185]"
                          : isCorrectHighlight
                            ? "bg-emerald-600 text-white"
                            : isWrongSelected
                              ? "bg-red-600 text-white"
                              : "bg-[#8F2D22] text-white"
                      }`}
                    >
                      {opt.key}
                    </span>
                    <span
                      className={`min-w-0 flex-1 break-words text-sm leading-snug sm:text-base ${
                        isEliminated ? "line-through" : ""
                      }`}
                    >
                      {isEliminated ? "Đã loại bởi 50:50" : opt.text}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Phản hồi */}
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
                          ? feedback.isFinished
                            ? "Xuất sắc! Chinh phục đỉnh Triệu phú Văn học!"
                            : `Chính xác! Đạt mốc ${feedback.totalScore.toLocaleString("vi-VN")} điểm`
                          : feedback.timedOut
                            ? "Hết giờ! Cuộc chơi dừng lại."
                            : `Rất tiếc! Đáp án đúng là ${feedback.correctOption}.`}
                      </span>
                    </div>
                  </div>

                  {feedback.stoppedByWrong && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 text-xs font-bold text-[#8F2D22]">
                      <ShieldCheck className="h-4 w-4" />
                      Điểm bảo toàn theo mốc an toàn:{" "}
                      {feedback.safeScoreLocked.toLocaleString("vi-VN")} điểm
                    </p>
                  )}

                  {feedback.explanationMarkdown && (
                    <div className="mt-3 rounded-xl bg-white/75 p-3 text-xs leading-relaxed text-[#3A332C] sm:text-sm">
                      <MarkdownRenderer content={feedback.explanationMarkdown} />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (feedback.isFinished) {
                      setPhase("FINISHED");
                    } else {
                      void loadNextQuestion(participant.playerToken);
                    }
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8F2D22] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#732219] disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      {feedback.isFinished
                        ? "Xem bảng vàng"
                        : "Lên bậc điểm tiếp theo"}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Thang bậc điểm bên phải (desktop) / xếp gọn bên dưới (mobile) */}
        <aside className="editorial-card h-fit rounded-3xl p-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#ECE3D3] pb-2.5">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9A6B2F]">
              <Crown className="h-4 w-4" />
              Thang bậc điểm
            </span>
            <span className="text-[11px] font-semibold text-[#57534E]">
              {ladder.length} bậc
            </span>
          </div>

          <div className="mt-2.5 flex flex-col-reverse gap-1">
            {ladder.map((rung) => {
              const isCurrent = currentQuestion.index + 1 === rung.step;
              const isCleared = currentQuestion.index + 1 > rung.step;

              return (
                <div
                  key={rung.step}
                  className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                    isCurrent
                      ? "bg-[#8F2D22] font-bold text-white shadow-xs"
                      : isCleared
                        ? "bg-emerald-50 font-semibold text-emerald-800"
                        : rung.isSafeMilestone
                          ? "border border-[#D8BE8D] bg-[#FAF5EA] font-bold text-[#7A5221]"
                          : "text-[#57534E]"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="w-5 font-mono text-[11px] opacity-80">
                      {rung.step}.
                    </span>
                    {rung.isSafeMilestone && <span>★</span>}
                  </span>
                  <span className="font-mono">
                    {rung.points.toLocaleString("vi-VN")}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11px] text-[#57534E]">
            ★ Mốc an toàn: giữ chắc điểm nếu trả lời sai ở các bậc cao hơn.
          </p>
        </aside>
      </div>
    );
  }

  // ===== MÀN HÌNH HOÀN THÀNH =====
  const wonAll =
    Boolean(participant?.finished) && !millionaireState?.stoppedByWrong;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="editorial-card overflow-hidden rounded-3xl">
        <div className="h-1.5 bg-gradient-to-r from-[#9A6B2F] via-[#E5B95C] to-[#8F2D22]" />
        <div className="p-6 text-center sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF5EA] text-3xl">
            {wonAll ? "👑" : (participant?.avatar ?? "🎓")}
          </div>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
            {roomClosedNotice && !participant?.finished
              ? "Phòng Triệu phú đã kết thúc"
              : wonAll
                ? "Chúc mừng Triệu phú Văn học!"
                : "Hoàn thành lượt ngồi ghế nóng!"}
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {millionaireState?.stoppedByWrong
              ? `Em đã dừng cuộc chơi và bảo toàn mốc an toàn ${millionaireState.safeScoreLocked.toLocaleString("vi-VN")} điểm.`
              : roomTitle}
          </p>

          {participant && (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#57534E]">
                  Điểm chung cuộc
                </p>
                <p className="font-display mt-1 text-2xl font-bold text-[#8F2D22]">
                  {participant.score.toLocaleString("vi-VN")}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#57534E]">
                  Vượt qua số bậc
                </p>
                <p className="font-display mt-1 text-2xl font-bold text-[#244F44]">
                  {participant.correctCount}/{totalQuestions}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FAF6EE] p-4">
                <p className="text-xs font-semibold text-[#57534E]">
                  Trợ giúp đã dùng
                </p>
                <p className="font-display mt-1 text-2xl font-bold text-[#9A6B2F]">
                  {[
                    lifelines.fiftyFiftyUsed,
                    lifelines.askAiUsed,
                    lifelines.skipUsed,
                  ].filter(Boolean).length}
                  /3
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

      <MillionaireLeaderboardCard
        entries={leaderboard}
        myId={participant?.id ?? null}
        refreshing={refreshingBoard}
        onRefresh={refreshLeaderboard}
      />
    </div>
  );
}

function MillionaireLeaderboardCard({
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
          <Crown className="h-5 w-5 text-[#9A6B2F]" />
          <h2 className="font-display text-lg font-bold text-[#1C1917]">
            Bảng vàng Triệu phú Văn học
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
          Chưa có thí sinh nào hoàn thành ghế nóng.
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
                    ? "border-[#9A6B2F] bg-[#FAF5EA]"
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
                        <span className="ml-1.5 text-xs font-semibold text-[#9A6B2F]">
                          (Bạn)
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      Vượt {entry.correctCount} bậc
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
