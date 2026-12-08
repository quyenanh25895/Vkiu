"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import {
  GAME_AVATARS,
  GAME_MODE_LABELS,
  type LeaderboardEntry,
  type PublicGameQuestion,
  type TeamConfig,
  type TeamLeaderboardEntry,
} from "@/lib/game";
import { playGameSound } from "@/lib/game-sound";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";

interface ParticipantState {
  id: string;
  playerToken: string;
  nickname: string;
  avatar: string;
  teamName?: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  currentIndex: number;
  finished: boolean;
}

interface FeedbackState {
  selectedOption: string;
  isCorrect: boolean;
  timedOut: boolean;
  correctOption: string;
  explanationMarkdown: string;
  earnedPoints: number;
  isFinished: boolean;
}

interface GamePlayerArenaProps {
  pinCode: string;
  roomMode: string;
  teams: TeamConfig[];
  roomTitle: string;
  roomStatus: string;
  secondsPerQuestion: number;
  totalQuestions: number;
  defaultNickname: string;
  initialLeaderboard: LeaderboardEntry[];
  initialTeamLeaderboard: TeamLeaderboardEntry[];
}

const OPTION_STYLES = [
  {
    key: "A" as const,
    badge: "bg-[#8F2D22] text-white",
    border: "border-[#8F2D22]/25 hover:border-[#8F2D22] hover:bg-[#8F2D22]/5",
  },
  {
    key: "B" as const,
    badge: "bg-[#244F44] text-white",
    border: "border-[#244F44]/25 hover:border-[#244F44] hover:bg-[#244F44]/5",
  },
  {
    key: "C" as const,
    badge: "bg-[#9A6B2F] text-white",
    border: "border-[#9A6B2F]/25 hover:border-[#9A6B2F] hover:bg-[#9A6B2F]/5",
  },
  {
    key: "D" as const,
    badge: "bg-[#3B4D7A] text-white",
    border: "border-[#3B4D7A]/25 hover:border-[#3B4D7A] hover:bg-[#3B4D7A]/5",
  },
];

function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#8F2D22", "#B8925A", "#244F44", "#E5B95C", "#3B4D7A"];
    const pieces = Array.from({ length: 85 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height * 0.5,
      size: 6 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 3.2,
      vy: 2.5 + Math.random() * 3.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.16,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frameId = 0;
    const start = performance.now();

    function tick(now: number) {
      if (!ctx || !canvas) return;
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 3600);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }

      if (elapsed < 3600) {
        frameId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}

export function GamePlayerArena({
  pinCode,
  roomMode,
  teams,
  roomTitle,
  roomStatus,
  secondsPerQuestion,
  totalQuestions,
  defaultNickname,
  initialLeaderboard,
  initialTeamLeaderboard,
}: GamePlayerArenaProps) {
  const storageKey = `vkiu_game_token_${pinCode}`;
  const isTeamMode = roomMode === "TEAM_BATTLE" && teams.length >= 2;
  const teamColorMap = new Map(teams.map((t) => [t.name, t.color]));

  const [phase, setPhase] = useState<
    "CHECKING" | "JOIN" | "PLAYING" | "FEEDBACK" | "FINISHED"
  >("CHECKING");
  const [nickname, setNickname] = useState(defaultNickname);
  const [avatar, setAvatar] = useState<string>(GAME_AVATARS[0]);
  const [selectedTeam, setSelectedTeam] = useState<string>("");
  const [participant, setParticipant] = useState<ParticipantState | null>(null);
  const [currentQuestion, setCurrentQuestion] =
    useState<PublicGameQuestion | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(secondsPerQuestion);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);
  const [teamLeaderboard, setTeamLeaderboard] = useState<TeamLeaderboardEntry[]>(
    initialTeamLeaderboard
  );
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

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const enterPlayingQuestion = useCallback(
    (question: PublicGameQuestion, remainingSec: number) => {
      submittedQuestionIdRef.current = null;
      const safeRemaining = Math.max(0, remainingSec);
      deadlineMsRef.current = Date.now() + safeRemaining * 1000;
      lastTickSecRef.current = safeRemaining;
      setFeedback(null);
      setCurrentQuestion(question);
      setSecondsLeft(safeRemaining);
      setPhase("PLAYING");
    },
    []
  );

  useEffect(() => {
    try {
      const savedMute = localStorage.getItem("vkiu_game_muted");
      if (savedMute === "1") setMuted(true);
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

  const refreshLeaderboard = useCallback(async () => {
    try {
      setRefreshingBoard(true);
      const res = await fetch(`/api/game/${pinCode}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        room: { status: string };
        leaderboard: LeaderboardEntry[];
        teamLeaderboard?: TeamLeaderboardEntry[];
      };
      setLeaderboard(data.leaderboard);
      if (Array.isArray(data.teamLeaderboard)) {
        setTeamLeaderboard(data.teamLeaderboard);
      }
      if (data.room.status !== "OPEN") {
        setRoomClosedNotice(true);
      }
    } catch {
      // ignore
    } finally {
      setRefreshingBoard(false);
    }
  }, [pinCode]);

  // Tự động khôi phục phiên chơi nếu có playerToken lưu trong localStorage
  useEffect(() => {
    let cancelled = false;
    async function tryReconnect() {
      let savedToken: string | null = null;
      try {
        savedToken = localStorage.getItem(storageKey);
      } catch {
        savedToken = null;
      }

      if (!savedToken) {
        if (!cancelled) setPhase("JOIN");
        return;
      }

      try {
        const res = await fetch(`/api/game/${pinCode}/join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerToken: savedToken }),
        });

        if (!res.ok) {
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
          if (!cancelled) setPhase("JOIN");
          return;
        }

        const data = (await res.json()) as {
          participant: ParticipantState;
          currentQuestion: PublicGameQuestion | null;
          remainingSeconds: number;
          roomClosed?: boolean;
          leaderboard?: LeaderboardEntry[];
          teamLeaderboard?: TeamLeaderboardEntry[];
        };

        if (cancelled) return;
        setParticipant(data.participant);
        if (data.leaderboard) setLeaderboard(data.leaderboard);
        if (Array.isArray(data.teamLeaderboard)) {
          setTeamLeaderboard(data.teamLeaderboard);
        }
        if (data.roomClosed) setRoomClosedNotice(true);

        if (data.participant.finished || !data.currentQuestion) {
          setPhase("FINISHED");
        } else {
          enterPlayingQuestion(data.currentQuestion, data.remainingSeconds);
        }
      } catch {
        if (!cancelled) setPhase("JOIN");
      }
    }

    void tryReconnect();
    return () => {
      cancelled = true;
    };
  }, [pinCode, storageKey, enterPlayingQuestion]);

  const resyncSession = useCallback(
    async (token: string) => {
      try {
        const res = await fetch(`/api/game/${pinCode}/join`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playerToken: token }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as {
          participant: ParticipantState;
          currentQuestion: PublicGameQuestion | null;
          remainingSeconds: number;
          roomClosed?: boolean;
          leaderboard?: LeaderboardEntry[];
          teamLeaderboard?: TeamLeaderboardEntry[];
        };
        setParticipant(data.participant);
        if (data.leaderboard) setLeaderboard(data.leaderboard);
        if (Array.isArray(data.teamLeaderboard)) {
          setTeamLeaderboard(data.teamLeaderboard);
        }
        if (data.roomClosed) setRoomClosedNotice(true);
        if (data.participant.finished || !data.currentQuestion) {
          setPhase("FINISHED");
        } else {
          enterPlayingQuestion(data.currentQuestion, data.remainingSeconds);
        }
        return true;
      } catch {
        return false;
      }
    },
    [pinCode, enterPlayingQuestion]
  );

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
          isCorrect: boolean;
          timedOut: boolean;
          correctOption: string;
          explanationMarkdown: string;
          earnedPoints: number;
          totalScore: number;
          streak: number;
          bestStreak: number;
          correctCount: number;
          currentIndex: number;
          isFinished: boolean;
          leaderboard?: LeaderboardEntry[];
          teamLeaderboard?: TeamLeaderboardEntry[];
        };

        if (!res.ok) {
          if (res.status === 403) {
            setRoomClosedNotice(true);
            await refreshLeaderboard();
            setPhase("FINISHED");
            setBusy(false);
            return;
          }
          // 409: đề vừa thay đổi hoặc tab khác đã trả lời -> tự đồng bộ lại trạng thái mới nhất từ server
          if (res.status === 409) {
            const synced = await resyncSession(participant.playerToken);
            setBusy(false);
            if (synced) return;
          }
          setError(data.error ?? "Không thể ghi nhận đáp án.");
          submittedQuestionIdRef.current = null;
          setBusy(false);
          return;
        }

        setParticipant((prev) =>
          prev
            ? {
                ...prev,
                score: data.totalScore,
                streak: data.streak,
                bestStreak: data.bestStreak,
                correctCount: data.correctCount,
                currentIndex: data.currentIndex,
                finished: data.isFinished,
              }
            : prev
        );

        if (data.leaderboard) {
          setLeaderboard(data.leaderboard);
        }
        if (Array.isArray(data.teamLeaderboard)) {
          setTeamLeaderboard(data.teamLeaderboard);
        }

        if (data.isCorrect) {
          playGameSound(data.streak >= 2 ? "streak" : "correct", mutedRef.current);
        } else {
          playGameSound("wrong", mutedRef.current);
        }

        setFeedback({
          selectedOption,
          isCorrect: data.isCorrect,
          timedOut: data.timedOut,
          correctOption: data.correctOption,
          explanationMarkdown: data.explanationMarkdown,
          earnedPoints: data.earnedPoints,
          isFinished: data.isFinished,
        });
        setPhase("FEEDBACK");
      } catch {
        setError("Lỗi mạng khi gửi đáp án. Vui lòng thử lại.");
        submittedQuestionIdRef.current = null;
      } finally {
        setBusy(false);
      }
    },
    [participant, currentQuestion, pinCode, refreshLeaderboard, resyncSession]
  );

  // Đồng hồ đếm ngược bám theo đồng hồ thực (wall-clock) để không bị trễ khi chuyển tab hoặc bật/tắt âm thanh
  useEffect(() => {
    if (phase !== "PLAYING" || !currentQuestion) return;

    const updateRemaining = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadlineMsRef.current - Date.now()) / 1000)
      );
      if (remaining !== lastTickSecRef.current) {
        lastTickSecRef.current = remaining;
        setSecondsLeft(remaining);
        if (remaining > 0 && remaining <= 3) {
          playGameSound("tick", mutedRef.current);
        }
      }
      if (remaining <= 0) {
        void submitAnswer("TIMEOUT");
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 250);
    return () => clearInterval(interval);
  }, [phase, currentQuestion, submitAnswer]);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 25) {
      setError("Vui lòng nhập tên hiển thị dài từ 2 đến 25 ký tự.");
      return;
    }
    if (isTeamMode && !selectedTeam) {
      setError("Vui lòng chọn đội của bạn trước khi bắt đầu.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const res = await fetch(`/api/game/${pinCode}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: trimmed,
          avatar,
          ...(isTeamMode ? { teamName: selectedTeam } : {}),
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        participant: ParticipantState;
        currentQuestion: PublicGameQuestion | null;
        remainingSeconds: number;
        leaderboard?: LeaderboardEntry[];
        teamLeaderboard?: TeamLeaderboardEntry[];
      };

      if (!res.ok) {
        setError(data.error ?? "Không thể vào phòng chơi.");
        setBusy(false);
        return;
      }

      try {
        localStorage.setItem(storageKey, data.participant.playerToken);
      } catch {
        // ignore
      }

      setParticipant(data.participant);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      if (Array.isArray(data.teamLeaderboard)) {
        setTeamLeaderboard(data.teamLeaderboard);
      }

      if (data.currentQuestion) {
        enterPlayingQuestion(data.currentQuestion, data.remainingSeconds);
      } else {
        setPhase("FINISHED");
      }
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

  const handleNextStep = useCallback(async () => {
    if (!participant || busy) return;

    if (feedback?.isFinished) {
      playGameSound("finish", mutedRef.current);
      setPhase("FINISHED");
      void refreshLeaderboard();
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
        participant: ParticipantState;
        currentQuestion: PublicGameQuestion | null;
        remainingSeconds: number;
        roomClosed?: boolean;
        leaderboard?: LeaderboardEntry[];
        teamLeaderboard?: TeamLeaderboardEntry[];
      };

      if (!res.ok) {
        setError(data.error ?? "Không thể tải câu hỏi tiếp theo.");
        setBusy(false);
        return;
      }

      setParticipant(data.participant);
      if (data.leaderboard) setLeaderboard(data.leaderboard);
      if (Array.isArray(data.teamLeaderboard)) {
        setTeamLeaderboard(data.teamLeaderboard);
      }
      if (data.roomClosed) setRoomClosedNotice(true);

      if (data.participant.finished || !data.currentQuestion) {
        playGameSound("finish", mutedRef.current);
        setPhase("FINISHED");
      } else {
        enterPlayingQuestion(data.currentQuestion, data.remainingSeconds);
      }
    } catch {
      setError("Mất kết nối tạm thời. Bấm lại để tiếp tục.");
    } finally {
      setBusy(false);
    }
  }, [participant, busy, feedback, pinCode, refreshLeaderboard, enterPlayingQuestion]);

  // Phím tắt A/B/C/D hoặc 1/2/3/4 và Enter khi chuyển câu
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (phase === "PLAYING" && currentQuestion && !busy) {
        const key = e.key.toUpperCase();
        const map: Record<string, "A" | "B" | "C" | "D"> = {
          A: "A",
          "1": "A",
          B: "B",
          "2": "B",
          C: "C",
          "3": "C",
          D: "D",
          "4": "D",
        };
        const choice = map[key];
        if (choice) {
          const textMap = {
            A: currentQuestion.optionA,
            B: currentQuestion.optionB,
            C: currentQuestion.optionC,
            D: currentQuestion.optionD,
          };
          if (textMap[choice]?.trim()) {
            void submitAnswer(choice);
          }
        }
      } else if (phase === "FEEDBACK" && !busy) {
        if (
          e.target instanceof HTMLButtonElement ||
          e.target instanceof HTMLAnchorElement
        ) {
          return;
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void handleNextStep();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, currentQuestion, busy, submitAnswer, handleNextStep]);

  if (phase === "CHECKING") {
    return (
      <div className="editorial-card mx-auto max-w-xl rounded-3xl p-10 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#8F2D22]" />
        <p className="mt-3 text-sm font-medium text-[#57534E]">
          Đang chuẩn bị phòng đấu trường...
        </p>
      </div>
    );
  }

  // MÀN HÌNH 1: GIA NHẬP PHÒNG
  if (phase === "JOIN") {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div className="editorial-card overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-[#B8925A]/60 bg-[#FAF5EA] px-3 py-1 font-mono text-xs font-bold tracking-widest text-[#8F2D22]">
                  PIN: {pinCode}
                </span>
                {isTeamMode && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#244F44]/12 px-2.5 py-1 text-xs font-bold text-[#244F44]">
                    <Shield className="h-3.5 w-3.5" />
                    {GAME_MODE_LABELS[roomMode]}
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold text-[#57534E]">
                {totalQuestions} câu • {secondsPerQuestion} giây/câu
              </span>
            </div>

            <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
              {roomTitle}
            </h1>

            {roomClosedNotice ? (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-semibold">Phòng chơi này hiện đã đóng.</p>
                <p className="mt-1 text-xs">
                  Bạn vẫn có thể xem bảng xếp hạng chung cuộc bên dưới hoặc nhập mã PIN phòng khác.
                </p>
              </div>
            ) : (
              <form onSubmit={handleJoinSubmit} className="mt-5 space-y-5">
                <div>
                  <label
                    htmlFor="player-nickname"
                    className="block text-xs font-bold uppercase tracking-wider text-[#3A332C]"
                  >
                    Tên hiển thị trên bảng xếp hạng *
                  </label>
                  <input
                    id="player-nickname"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="VD: Nguyễn Minh Khôi - 9A"
                    maxLength={25}
                    required
                    disabled={busy}
                    className="mt-1.5 w-full rounded-xl border-2 border-[#D8CCB8] bg-[#FFFDF9] px-4 py-3 text-base font-semibold text-[#1C1917] placeholder:font-normal placeholder:text-[#A39A8E] focus:border-[#8F2D22] focus:outline-none"
                  />
                </div>

                {isTeamMode && (
                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wider text-[#3A332C]">
                      Chọn đội thi đấu của bạn *
                    </span>
                    <div className="mt-2 grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
                      {teams.map((team) => {
                        const isPicked = selectedTeam === team.name;
                        return (
                          <button
                            key={team.name}
                            type="button"
                            onClick={() => {
                              setSelectedTeam(team.name);
                              if (error) setError(null);
                            }}
                            aria-pressed={isPicked}
                            className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-bold transition-all ${
                              isPicked
                                ? "scale-[1.01] bg-[#FAF5EA] text-[#1C1917] shadow-xs"
                                : "border-[#E5DCCB] bg-[#FFFDF9] text-[#3A332C] hover:border-[#B8925A]"
                            }`}
                            style={
                              isPicked ? { borderColor: team.color } : undefined
                            }
                          >
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full"
                              style={{ backgroundColor: team.color }}
                            />
                            <span className="truncate">{team.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-[#3A332C]">
                    Chọn biểu tượng đại diện
                  </span>
                  <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {GAME_AVATARS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setAvatar(emoji)}
                        aria-label={`Chọn biểu tượng ${emoji}`}
                        aria-pressed={avatar === emoji}
                        className={`flex h-12 items-center justify-center rounded-xl border-2 text-2xl transition-all ${
                          avatar === emoji
                            ? "scale-105 border-[#8F2D22] bg-[#FAF2E8] shadow-xs"
                            : "border-[#E5DCCB] bg-[#FFFDF9] hover:border-[#B8925A]"
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#8F2D22] px-5 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#732219] disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Đang vào phòng...</span>
                    </>
                  ) : (
                    <>
                      <span>Bắt đầu thi đấu</span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Nếu phòng đóng, hiện luôn BXH Đội (nếu Đấu tổ) + BXH cá nhân */}
        {roomClosedNotice && isTeamMode && teamLeaderboard.length > 0 && (
          <div className="editorial-card rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#8F2D22]" />
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                Bảng xếp hạng Các Đội
              </h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {teamLeaderboard.map((team, idx) => (
                <div
                  key={team.teamName}
                  className="min-w-0 rounded-2xl border-2 bg-[#FFFDF9] p-3.5"
                  style={{ borderColor: `${team.color}40` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-bold text-[#1C1917]">
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}{" "}
                      {team.teamName}
                    </span>
                    <span className="shrink-0 text-xs text-[#57534E] tabular-nums">
                      {team.memberCount} bạn
                    </span>
                  </div>
                  <p
                    className="font-display mt-1.5 text-xl font-extrabold tabular-nums"
                    style={{ color: team.color }}
                  >
                    {team.averageScore.toLocaleString("vi-VN")} đ TB
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
        {roomClosedNotice && leaderboard.length > 0 && (
          <LeaderboardCard
            leaderboard={leaderboard}
            totalQuestions={totalQuestions}
            currentParticipantId={null}
            teamColorMap={teamColorMap}
            onRefresh={refreshLeaderboard}
            refreshing={refreshingBoard}
          />
        )}
      </div>
    );
  }

  // MÀN HÌNH 3: TỔNG KẾT + PODIUM TOP 3 + BXH
  if (phase === "FINISHED") {
    const myRankIndex = participant
      ? leaderboard.findIndex((item) => item.id === participant.id)
      : -1;
    const top3 = leaderboard.slice(0, 3);
    const podiumOrder = [top3[1], top3[0], top3[2]];

    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <ConfettiCanvas />

        <div className="editorial-card overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
          <div className="p-4 text-center sm:p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF5EA] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#8F2D22]">
              <Trophy className="h-3.5 w-3.5 text-[#B8925A]" />
              {roomClosedNotice && !participant?.finished
                ? "Phòng chơi đã kết thúc"
                : "Hoàn thành thử thách!"}
            </span>

            <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
              {roomTitle}
            </h1>

            {participant && (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-[#57534E]">
                    Tổng điểm
                  </p>
                  <p className="font-display mt-1 text-2xl font-extrabold text-[#8F2D22] tabular-nums">
                    {participant.score.toLocaleString("vi-VN")}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-[#57534E]">
                    Xếp hạng
                  </p>
                  <p className="font-display mt-1 text-2xl font-extrabold text-[#1C1917] tabular-nums">
                    {myRankIndex >= 0 ? `#${myRankIndex + 1}` : "—"}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-[#57534E]">
                    Câu đúng
                  </p>
                  <p className="font-display mt-1 text-2xl font-extrabold text-[#244F44] tabular-nums">
                    {participant.correctCount}/{totalQuestions}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-[#57534E]">
                    Chuỗi cao nhất
                  </p>
                  <p className="font-display mt-1 text-2xl font-extrabold text-[#9A6B2F] tabular-nums">
                    {participant.bestStreak} 🔥
                  </p>
                </div>
              </div>
            )}

            {/* Bục vinh danh Top 3 */}
            {top3.length > 0 && (
              <div className="mt-7 grid grid-cols-3 items-end gap-1.5 sm:gap-4">
                {podiumOrder.map((entry, idx) => {
                  const rank = idx === 1 ? 1 : idx === 0 ? 2 : 3;
                  const heightClass =
                    rank === 1
                      ? "min-h-[148px] border-[#D4A44C] bg-[#FDF6E4] sm:min-h-[156px]"
                      : rank === 2
                        ? "min-h-[126px] border-[#C5BEB2] bg-[#F8F6F1] sm:min-h-[132px]"
                        : "min-h-[112px] border-[#CFA181] bg-[#FAF2EA] sm:min-h-[116px]";
                  const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉";

                  if (!entry) {
                    return <div key={`empty-${rank}`} />;
                  }

                  return (
                    <div
                      key={entry.id}
                      className={`flex min-w-0 flex-col items-center justify-end rounded-2xl border-2 p-1.5 text-center sm:p-3 ${heightClass}`}
                    >
                      <span className="text-xl sm:text-3xl">{medal}</span>
                      <span className="mt-1 text-xl sm:text-2xl">{entry.avatar}</span>
                      <p className="mt-1 line-clamp-1 w-full text-[11px] font-bold text-[#1C1917] sm:text-sm">
                        {entry.nickname}
                      </p>
                      <p className="font-display mt-0.5 text-xs font-extrabold text-[#8F2D22] tabular-nums min-[380px]:text-sm sm:text-base">
                        {entry.score.toLocaleString("vi-VN")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void refreshLeaderboard()}
                disabled={refreshingBoard}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#244F44] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B3D34] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshingBoard ? "animate-spin" : ""}`}
                />
                <span>Cập nhật bảng xếp hạng</span>
              </button>

              <Link
                href="/choi"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-4 py-2 text-sm font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
              >
                <span>Nhập mã PIN phòng khác</span>
              </Link>
            </div>
          </div>
        </div>

        {isTeamMode && teamLeaderboard.length > 0 && (
          <div className="editorial-card rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#8F2D22]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#1C1917]">
                  Bảng xếp hạng Các Đội
                </h2>
                <p className="text-xs text-[#57534E]">
                  Tính theo điểm trung bình mỗi thành viên trong đội
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {teamLeaderboard.map((team, idx) => {
                const isMyTeam = participant?.teamName === team.teamName;
                const medal =
                  idx === 0
                    ? "🥇"
                    : idx === 1
                      ? "🥈"
                      : idx === 2
                        ? "🥉"
                        : `#${idx + 1}`;
                return (
                  <div
                    key={team.teamName}
                    className={`min-w-0 rounded-2xl border-2 p-4 ${
                      isMyTeam ? "bg-[#FAF5EA] shadow-xs" : "bg-[#FFFDF9]"
                    }`}
                    style={{
                      borderColor: isMyTeam ? team.color : `${team.color}38`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="text-xl">{medal}</span>
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: team.color }}
                        />
                        <span className="truncate font-bold text-[#1C1917]">
                          {team.teamName}
                        </span>
                        {isMyTeam && (
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: team.color }}
                          >
                            Đội bạn
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#57534E] tabular-nums">
                        {team.memberCount} bạn
                      </span>
                    </div>
                    <p
                      className="font-display mt-2 text-2xl font-extrabold tabular-nums"
                      style={{ color: team.color }}
                    >
                      {team.averageScore.toLocaleString("vi-VN")} đ TB
                    </p>
                    <p className="text-xs text-[#57534E] tabular-nums">
                      Tổng đội: {team.totalScore.toLocaleString("vi-VN")} điểm
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <LeaderboardCard
          leaderboard={leaderboard}
          totalQuestions={totalQuestions}
          currentParticipantId={participant?.id ?? null}
          teamColorMap={teamColorMap}
          onRefresh={refreshLeaderboard}
          refreshing={refreshingBoard}
        />
      </div>
    );
  }

  // MÀN HÌNH 2: ĐANG CHƠI & PHẢN HỒI TỨC THÌ
  if (!currentQuestion || !participant) return null;

  const progressPct = Math.max(
    0,
    Math.min(100, (secondsLeft / Math.max(1, secondsPerQuestion)) * 100)
  );
  const isUrgent = phase === "PLAYING" && secondsLeft <= 5;

  const options = OPTION_STYLES.map((st) => ({
    ...st,
    text:
      st.key === "A"
        ? currentQuestion.optionA
        : st.key === "B"
          ? currentQuestion.optionB
          : st.key === "C"
            ? currentQuestion.optionC
            : currentQuestion.optionD,
  })).filter((o) => o.text.trim().length > 0);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Thanh trạng thái HUD */}
      <div className="editorial-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="shrink-0 text-2xl">{participant.avatar}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="max-w-[145px] truncate text-sm font-bold text-[#1C1917] sm:max-w-[240px]">
                {participant.nickname}
              </p>
              {participant.teamName && (
                <span
                  className="max-w-[110px] truncate rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                  style={{
                    backgroundColor:
                      teamColorMap.get(participant.teamName) ?? "#8F2D22",
                  }}
                >
                  {participant.teamName}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-[#57534E] tabular-nums">
              Câu {currentQuestion.index + 1} / {currentQuestion.total}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {participant.streak >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800 tabular-nums">
              <Flame className="h-3.5 w-3.5" />
              x{participant.streak}
            </span>
          )}

          <div className="rounded-xl bg-[#FAF5EA] px-3 py-1.5 text-right">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
              Điểm
            </span>
            <span className="font-display text-base font-extrabold text-[#8F2D22] tabular-nums">
              {participant.score.toLocaleString("vi-VN")}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
            title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2D7C5] bg-[#FFFDF9] text-[#4A433C] hover:bg-[#F7F1E5]"
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Thanh đếm ngược */}
      <div className="editorial-card overflow-hidden rounded-2xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span className="text-[#57534E]">
            {phase === "PLAYING" ? "Thời gian còn lại" : "Đã ghi nhận câu trả lời"}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-sm tabular-nums ${
              isUrgent ? "animate-pulse text-red-700" : "text-[#1C1917]"
            }`}
          >
            <Clock className="h-4 w-4" />
            {secondsLeft}s
          </span>
        </div>

        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
          <div
            className={`h-full rounded-full transition-all duration-1000 ease-linear ${
              isUrgent ? "bg-red-600" : "bg-[#244F44]"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Ngữ liệu nếu có */}
        {(currentQuestion.sectionTitle || currentQuestion.sectionPassage) && (
          <div className="mt-4 rounded-xl border border-[#E5DCCB] bg-[#FAF6EE] p-3.5 text-sm">
            {currentQuestion.sectionTitle && (
              <p className="font-semibold text-[#8F2D22]">
                {currentQuestion.sectionTitle}
              </p>
            )}
            {currentQuestion.sectionPassage && (
              <div className="mt-1.5 max-h-40 overflow-y-auto pr-1 text-xs leading-relaxed">
                <MarkdownRenderer content={currentQuestion.sectionPassage} />
              </div>
            )}
          </div>
        )}

        {/* Nội dung câu hỏi */}
        <div className="mt-5 text-lg font-semibold leading-relaxed text-[#1C1917] sm:text-xl">
          <MarkdownRenderer
            content={currentQuestion.contentMarkdown}
            className="[&_p:last-child]:mb-0"
          />
        </div>

        {currentQuestion.imageUrl && (
          <div className="mt-4 overflow-hidden rounded-xl border border-[#E5DCCB] bg-[#FFFDF9] p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentQuestion.imageUrl}
              alt="Minh họa câu hỏi"
              className="mx-auto max-h-64 rounded-lg object-contain"
            />
          </div>
        )}

        {/* 4 nút đáp án A/B/C/D */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {options.map((opt) => {
            let stateClasses = `bg-[#FFFDF9] ${opt.border}`;

            if (phase === "FEEDBACK" && feedback) {
              if (opt.key === feedback.correctOption) {
                stateClasses =
                  "border-2 border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200";
              } else if (opt.key === feedback.selectedOption) {
                stateClasses = "border-2 border-red-500 bg-red-50 opacity-95";
              } else {
                stateClasses = "border-[#E5DCCB] bg-[#FAF6EE] opacity-55";
              }
            }

            return (
              <button
                key={opt.key}
                type="button"
                disabled={phase !== "PLAYING" || busy}
                onClick={() => void submitAnswer(opt.key)}
                className={`flex min-h-[68px] items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all active:scale-[0.99] disabled:cursor-default ${stateClasses}`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold shadow-xs ${opt.badge}`}
                >
                  {opt.key}
                </span>
                <span className="min-w-0 break-words pt-1 text-sm font-semibold leading-snug text-[#1C1917] sm:text-base">
                  {opt.text}
                </span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {/* Khung kết quả tức thì & giải thích */}
        {phase === "FEEDBACK" && feedback && (
          <div
            className={`mt-5 rounded-2xl border-2 p-4 sm:p-5 ${
              feedback.isCorrect
                ? "border-emerald-300 bg-emerald-50/80"
                : "border-red-200 bg-red-50/80"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2">
                {feedback.isCorrect ? (
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                ) : (
                  <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
                )}
                <p
                  className={`font-display min-w-0 break-words text-base font-bold sm:text-lg ${
                    feedback.isCorrect ? "text-emerald-900" : "text-red-900"
                  }`}
                >
                  {feedback.isCorrect
                    ? `Chính xác! +${feedback.earnedPoints.toLocaleString("vi-VN")} điểm`
                    : feedback.timedOut
                      ? `Hết giờ! Đáp án đúng là ${feedback.correctOption}`
                      : `Chưa chính xác! Đáp án đúng là ${feedback.correctOption}`}
                </p>
              </div>

              {feedback.isCorrect && participant.streak >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                  <Flame className="h-3.5 w-3.5" />
                  Chuỗi đúng {participant.streak} câu liên tiếp!
                </span>
              )}
            </div>

            {feedback.explanationMarkdown && (
              <div className="mt-3 rounded-xl bg-white/80 p-3 text-sm text-[#2C2824]">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                  Giải thích nhanh
                </p>
                <MarkdownRenderer
                  content={feedback.explanationMarkdown}
                  className="[&_p:last-child]:mb-0"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleNextStep()}
              disabled={busy}
              className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#8F2D22] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#732219] disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang tải...</span>
                </>
              ) : feedback.isFinished ? (
                <>
                  <Trophy className="h-4 w-4" />
                  <span>Xem Bục vinh danh &amp; Bảng xếp hạng</span>
                </>
              ) : (
                <>
                  <span>Câu tiếp theo</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function LeaderboardCard({
  leaderboard,
  totalQuestions,
  currentParticipantId,
  teamColorMap,
  onRefresh,
  refreshing,
}: {
  leaderboard: LeaderboardEntry[];
  totalQuestions: number;
  currentParticipantId: string | null;
  teamColorMap: Map<string, string>;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  return (
    <div className="editorial-card rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-[#1C1917]">
          Bảng xếp hạng toàn phòng ({leaderboard.length})
        </h2>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {leaderboard.length === 0 ? (
        <p className="mt-4 text-sm text-[#57534E]">
          Chưa có người chơi nào ghi điểm trong phòng này.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {leaderboard.map((row, idx) => {
            const isMe = row.id === currentParticipantId;
            return (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${
                  isMe
                    ? "border-[#8F2D22] bg-[#FAF2E8] ring-1 ring-[#8F2D22]/30"
                    : "border-[#ECE3D3] bg-[#FFFDF9]"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                  <span className="w-7 shrink-0 text-center text-sm font-bold text-[#57534E] tabular-nums">
                    {idx === 0
                      ? "🥇"
                      : idx === 1
                        ? "🥈"
                        : idx === 2
                          ? "🥉"
                          : `#${idx + 1}`}
                  </span>
                  <span className="shrink-0 text-xl">{row.avatar}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="max-w-full truncate text-sm font-bold text-[#1C1917]">
                        {row.nickname}
                      </p>
                      {row.teamName && (
                        <span
                          className="max-w-[110px] shrink-0 truncate rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{
                            backgroundColor:
                              teamColorMap.get(row.teamName) ?? "#8F2D22",
                          }}
                        >
                          {row.teamName}
                        </span>
                      )}
                      {isMe && (
                        <span className="shrink-0 rounded-full bg-[#8F2D22] px-2 py-0.5 text-[10px] font-bold text-white">
                          Bạn
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#57534E] tabular-nums">
                      Đúng {row.correctCount}/{totalQuestions} câu
                      {row.bestStreak >= 2 ? ` • Chuỗi ${row.bestStreak} 🔥` : ""}
                    </p>
                  </div>
                </div>

                <span className="font-display shrink-0 text-base font-extrabold text-[#8F2D22] tabular-nums">
                  {row.score.toLocaleString("vi-VN")}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
