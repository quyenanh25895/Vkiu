"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { GAME_AVATARS, type LeaderboardEntry } from "@/lib/game";
import {
  formatMatchDuration,
  MATCH_WRONG_PENALTY_MS,
  type MatchedPairSummary,
  type PublicMatchBoard,
} from "@/lib/game-deck";

interface MatchParticipantState {
  id: string;
  playerToken: string;
  nickname: string;
  avatar: string;
  score: number;
  durationMs: number;
  correctCount: number;
  finished: boolean;
}

interface MatchCardsArenaProps {
  pinCode: string;
  roomTitle: string;
  roomStatus: string;
  totalPairs: number;
  publicDeckId: string | null;
  defaultNickname: string;
  initialLeaderboard: LeaderboardEntry[];
}

function playMatchSound(
  type: "match" | "wrong" | "finish",
  enabled: boolean
) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === "match") {
      [587.33, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.08, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.18);
      });
    } else if (type === "wrong") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(145, now + 0.18);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        gain.gain.setValueAtTime(0.1, now + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.38);
      });
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function MatchCardsArena({
  pinCode,
  roomTitle,
  roomStatus,
  totalPairs,
  publicDeckId,
  defaultNickname,
  initialLeaderboard,
}: MatchCardsArenaProps) {
  const storageKey = `quizznv_game_token_${pinCode}`;
  const [phase, setPhase] = useState<"join" | "playing" | "finished">("join");
  const [nickname, setNickname] = useState(defaultNickname);
  const [avatar, setAvatar] = useState<string>(GAME_AVATARS[0]);
  const [soundOn, setSoundOn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomClosedNotice, setRoomClosedNotice] = useState(
    roomStatus !== "OPEN"
  );

  const [participant, setParticipant] = useState<MatchParticipantState | null>(
    null
  );
  const [board, setBoard] = useState<PublicMatchBoard | null>(null);
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [wrongFlash, setWrongFlash] = useState<{
    leftToken: string;
    rightToken: string;
  } | null>(null);
  const [recentNote, setRecentNote] = useState<MatchedPairSummary | null>(null);

  // Đồng hồ bấm giây cục bộ neo theo thời điểm server trả về
  const [displayElapsedMs, setDisplayElapsedMs] = useState(0);
  const timerAnchorRef = useRef<{ baseElapsedMs: number; anchoredAt: number }>({
    baseElapsedMs: 0,
    anchoredAt: Date.now(),
  });

  const syncTimerAnchor = useCallback((elapsedMs: number) => {
    timerAnchorRef.current = {
      baseElapsedMs: Math.max(0, elapsedMs),
      anchoredAt: Date.now(),
    };
    setDisplayElapsedMs(Math.max(0, elapsedMs));
  }, []);

  // Khôi phục phiên nếu người chơi F5
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedToken = window.sessionStorage.getItem(storageKey);
    if (!savedToken) return;

    let cancelled = false;
    setLoading(true);
    fetch(`/api/game/${pinCode}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerToken: savedToken }),
    })
      .then(async (res) => {
        if (!res.ok) {
          window.sessionStorage.removeItem(storageKey);
          return;
        }
        const data = (await res.json()) as {
          participant: MatchParticipantState;
          matchBoard?: PublicMatchBoard;
          roomClosed?: boolean;
          leaderboard?: LeaderboardEntry[];
        };
        if (cancelled) return;
        setParticipant(data.participant);
        if (data.matchBoard) {
          setBoard(data.matchBoard);
          syncTimerAnchor(data.matchBoard.elapsedMs);
        }
        if (Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }
        if (data.participant.finished || data.roomClosed) {
          setRoomClosedNotice(Boolean(data.roomClosed));
          setPhase("finished");
        } else {
          setPhase("playing");
        }
      })
      .catch(() => {
        // Bỏ qua lỗi mạng khi tự khôi phục
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pinCode, storageKey, syncTimerAnchor]);

  // Chạy đồng hồ 0.1s trong khi đang ghép
  useEffect(() => {
    if (phase !== "playing") return;
    const id = setInterval(() => {
      const { baseElapsedMs, anchoredAt } = timerAnchorRef.current;
      setDisplayElapsedMs(baseElapsedMs + (Date.now() - anchoredAt));
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  // Tự động làm mới BXH khi đã hoàn thành
  useEffect(() => {
    if (phase !== "finished") return;
    const id = setInterval(() => {
      if (document.hidden) return;
      fetch(`/api/game/${pinCode}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { leaderboard?: LeaderboardEntry[] } | null) => {
          if (data && Array.isArray(data.leaderboard)) {
            setLeaderboard(data.leaderboard);
          }
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(id);
  }, [phase, pinCode]);

  const matchedLeftSet = useMemo(
    () => new Set(board?.matchedPairs.map((m) => m.leftToken) ?? []),
    [board]
  );
  const matchedRightSet = useMemo(
    () => new Set(board?.matchedPairs.map((m) => m.rightToken) ?? []),
    [board]
  );

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2) {
      setError("Vui lòng nhập tên hiển thị (tối thiểu 2 ký tự).");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/game/${pinCode}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: trimmed, avatar }),
      });
      const data = (await res.json()) as {
        error?: string;
        participant?: MatchParticipantState;
        matchBoard?: PublicMatchBoard;
      };
      if (!res.ok || !data.participant || !data.matchBoard) {
        setError(data.error ?? "Không thể vào phòng chơi.");
        setLoading(false);
        return;
      }

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(storageKey, data.participant.playerToken);
      }
      setParticipant(data.participant);
      setBoard(data.matchBoard);
      syncTimerAnchor(data.matchBoard.elapsedMs);
      setPhase("playing");
    } catch {
      setError("Lỗi kết nối máy chủ, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  const submitPair = useCallback(
    async (leftToken: string, rightToken: string) => {
      if (!participant || checking) return;
      setChecking(true);
      setError(null);
      try {
        const res = await fetch(`/api/game/${pinCode}/match`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerToken: participant.playerToken,
            leftToken,
            rightToken,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          matched?: boolean;
          alreadyMatched?: boolean;
          roomClosed?: boolean;
          leftToken?: string;
          rightToken?: string;
          front?: string;
          back?: string;
          note?: string;
          wrongAttempts?: number;
          penaltyMs?: number;
          elapsedMs?: number;
          finished?: boolean;
          durationMs?: number;
          score?: number;
          leaderboard?: LeaderboardEntry[];
        };

        if (data.roomClosed) {
          setRoomClosedNotice(true);
          if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
          setPhase("finished");
          return;
        }

        if (!res.ok) {
          if (res.status !== 409) {
            setError(data.error ?? "Không thể kiểm tra cặp thẻ.");
          }
          return;
        }

        if (typeof data.elapsedMs === "number") {
          syncTimerAnchor(data.elapsedMs);
        }

        if (data.matched) {
          playMatchSound(data.finished ? "finish" : "match", soundOn);
          const matchedSummary: MatchedPairSummary = {
            leftToken,
            rightToken,
            front: data.front ?? "",
            back: data.back ?? "",
            note: data.note ?? "",
          };
          setBoard((prev) => {
            if (!prev) return prev;
            const exists = prev.matchedPairs.some(
              (m) => m.leftToken === leftToken
            );
            return {
              ...prev,
              wrongAttempts: data.wrongAttempts ?? prev.wrongAttempts,
              penaltyMs: data.penaltyMs ?? prev.penaltyMs,
              matchedPairs: exists
                ? prev.matchedPairs
                : [...prev.matchedPairs, matchedSummary],
            };
          });
          if (matchedSummary.front && matchedSummary.back) {
            setRecentNote(matchedSummary);
          }

          if (data.finished) {
            setParticipant((prev) =>
              prev
                ? {
                    ...prev,
                    finished: true,
                    durationMs: data.durationMs ?? prev.durationMs,
                    score: data.score ?? prev.score,
                    correctCount: board?.totalPairs ?? totalPairs,
                  }
                : prev
            );
            if (Array.isArray(data.leaderboard)) {
              setLeaderboard(data.leaderboard);
            }
            setPhase("finished");
          }
        } else {
          playMatchSound("wrong", soundOn);
          setWrongFlash({ leftToken, rightToken });
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  wrongAttempts: data.wrongAttempts ?? prev.wrongAttempts + 1,
                  penaltyMs:
                    data.penaltyMs ??
                    (prev.wrongAttempts + 1) * MATCH_WRONG_PENALTY_MS,
                }
              : prev
          );
          setTimeout(() => {
            setWrongFlash(null);
          }, 550);
        }
      } catch {
        setError("Mất kết nối tạm thời, vui lòng chạm lại cặp thẻ.");
      } finally {
        setSelectedLeft(null);
        setSelectedRight(null);
        setChecking(false);
      }
    },
    [board?.totalPairs, checking, participant, pinCode, soundOn, syncTimerAnchor, totalPairs]
  );

  function handleSelectLeft(token: string) {
    if (checking || matchedLeftSet.has(token)) return;
    if (selectedLeft === token) {
      setSelectedLeft(null);
      return;
    }
    setSelectedLeft(token);
    if (selectedRight) {
      void submitPair(token, selectedRight);
    }
  }

  function handleSelectRight(token: string) {
    if (checking || matchedRightSet.has(token)) return;
    if (selectedRight === token) {
      setSelectedRight(null);
      return;
    }
    setSelectedRight(token);
    if (selectedLeft) {
      void submitPair(selectedLeft, token);
    }
  }

  // ===== MÀN HÌNH 1: NHẬP TÊN & AVATAR =====
  if (phase === "join") {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <div className="editorial-card overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#244F44] via-[#B8925A] to-[#8F2D22]" />
          <div className="p-5 sm:p-8">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#244F44]/25 bg-[#EDF5F2] px-3 py-1 text-xs font-bold text-[#244F44]">
                <Layers className="h-3.5 w-3.5" />
                Ghép đôi Thần tốc • PIN {pinCode.slice(0, 3)} {pinCode.slice(3)}
              </span>
              <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
                {roomTitle}
              </h1>
              <p className="mt-1.5 text-xs text-[#57534E] sm:text-sm">
                Ghép đúng <strong>{totalPairs} cặp thẻ</strong> nhanh nhất có thể! Mỗi lần ghép nhầm cộng phạt <strong>+3 giây</strong>.
              </p>
            </div>

            {roomClosedNotice ? (
              <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center text-sm text-amber-900">
                Phòng chơi này hiện đã đóng. Em có thể xem Bảng vàng phía dưới hoặc quay lại{" "}
                <Link href="/choi" className="font-bold underline">
                  Trung tâm Game
                </Link>
                .
              </div>
            ) : (
              <form onSubmit={handleJoin} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="match-nickname"
                    className="block text-xs font-semibold text-[#3A332C]"
                  >
                    Tên hiển thị của em *
                  </label>
                  <input
                    id="match-nickname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={25}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="VD: Minh Anh 9A"
                    className="mt-1.5 w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-4 py-3 text-base text-[#1C1917] focus:border-[#244F44] focus:outline-none sm:text-sm"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#3A332C]">
                    Chọn biểu tượng
                  </span>
                  <div className="mt-2 grid grid-cols-6 gap-2">
                    {GAME_AVATARS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setAvatar(icon)}
                        className={`flex h-11 items-center justify-center rounded-xl border-2 text-xl transition-transform ${
                          avatar === icon
                            ? "scale-105 border-[#244F44] bg-[#EDF5F2]"
                            : "border-[#E5DCCB] bg-[#FFFDF9] hover:border-[#B8925A]"
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#244F44] px-5 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#1B3D34] disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Đang xếp bảng thẻ...</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-5 w-5" />
                      <span>Bắt đầu ghép ngay!</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {roomClosedNotice && leaderboard.length > 0 && (
          <MatchLeaderboardCard
            leaderboard={leaderboard}
            totalPairs={totalPairs}
            myId={participant?.id ?? null}
          />
        )}
      </div>
    );
  }

  // ===== MÀN HÌNH 3: HOÀN THÀNH & BẢNG VÀNG THEO GIÂY =====
  if (phase === "finished" && participant) {
    const finalTotalMs = participant.durationMs;
    const wrongCount = board?.wrongAttempts ?? 0;
    const penaltyMs = wrongCount * MATCH_WRONG_PENALTY_MS;
    const rawTimeMs = Math.max(0, finalTotalMs - penaltyMs);
    const myRankIdx = leaderboard.findIndex((p) => p.id === participant.id);

    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="editorial-card overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#244F44] via-[#B8925A] to-[#8F2D22]" />
          <div className="p-5 text-center sm:p-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5F2] px-3.5 py-1 text-xs font-bold text-[#244F44]">
              <Sparkles className="h-3.5 w-3.5" />
              {roomClosedNotice && !participant.finished
                ? "Phòng đã đóng"
                : "Hoàn thành xuất sắc!"}
            </span>

            <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
              {participant.avatar} {participant.nickname}
            </h1>

            {participant.finished && (
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#244F44]/25 bg-[#EDF5F2] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#244F44]">
                    Tổng thành tích
                  </p>
                  <p className="font-display mt-1 text-2xl font-extrabold text-[#244F44] tabular-nums">
                    {formatMatchDuration(finalTotalMs)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                    Thời gian thực + Phạt
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#1C1917] tabular-nums">
                    {formatMatchDuration(rawTimeMs)}
                    {wrongCount > 0 ? (
                      <span className="ml-1 text-red-700">
                        (+{wrongCount * 3}s)
                      </span>
                    ) : (
                      <span className="ml-1 text-[#244F44]">(0 lỗi!)</span>
                    )}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#B8925A]/50 bg-[#FAF5EA] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8F2D22]">
                    Xếp hạng tạm thời
                  </p>
                  <p className="font-display mt-1 text-2xl font-extrabold text-[#8F2D22] tabular-nums">
                    {myRankIdx >= 0 ? `#${myRankIdx + 1}` : "—"}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {publicDeckId && (
                <Link
                  href={`/choi/the-nho/${publicDeckId}`}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#244F44] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B3D34]"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Ôn lại bộ thẻ bằng Lật Flashcards</span>
                </Link>
              )}
              <Link
                href="/choi"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-4 py-2 text-sm font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
              >
                Về Trung tâm Game
              </Link>
            </div>
          </div>
        </div>

        <MatchLeaderboardCard
          leaderboard={leaderboard}
          totalPairs={totalPairs}
          myId={participant.id}
        />
      </div>
    );
  }

  // ===== MÀN HÌNH 2: BẢNG GHÉP ĐÔI 2 CỘT =====
  const activeTotalPairs = board?.totalPairs ?? totalPairs;
  const matchedCount = board?.matchedPairs.length ?? 0;
  const wrongAttempts = board?.wrongAttempts ?? 0;
  const effectiveTimeMs =
    displayElapsedMs + wrongAttempts * MATCH_WRONG_PENALTY_MS;

  return (
    <div className="space-y-4">
      {/* Thanh HUD cố định phía trên */}
      <div className="editorial-card sticky top-2 z-20 rounded-2xl p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-xl">{participant?.avatar}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#1C1917]">
                {participant?.nickname}
              </p>
              <p className="text-[11px] font-semibold text-[#244F44] tabular-nums">
                Đã ghép: {matchedCount}/{activeTotalPairs} cặp
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {wrongAttempts > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700 tabular-nums">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Sai {wrongAttempts} (+{wrongAttempts * 3}s)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-1.5 font-mono text-sm font-bold text-[#FFFDF9] tabular-nums">
              <Clock className="h-4 w-4 text-[#D4A44C]" />
              {formatMatchDuration(effectiveTimeMs)}
            </span>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? "Tắt âm thanh" : "Bật âm thanh"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] text-[#4A433C] hover:bg-[#FAF6EE]"
            >
              {soundOn ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Thanh tiến độ */}
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
          <div
            className="h-full rounded-full bg-[#244F44] transition-all duration-300"
            style={{
              width: `${
                activeTotalPairs > 0
                  ? Math.min(100, Math.round((matchedCount / activeTotalPairs) * 100))
                  : 0
              }%`,
            }}
          />
        </div>
      </div>

      {/* Ghi chú nhanh khi vừa ghép đúng 1 cặp */}
      {recentNote && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#244F44]/25 bg-[#EDF5F2] px-4 py-2.5 text-xs text-[#1C1917]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]" />
          <div className="min-w-0 flex-1 break-words">
            <strong className="text-[#244F44]">Chính xác!</strong>{" "}
            <span className="font-semibold">{recentNote.front}</span> ↔{" "}
            <span className="font-semibold">{recentNote.back}</span>
            {recentNote.note && (
              <span className="text-[#4A433C]"> — {recentNote.note}</span>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Bảng 2 cột ghép đôi */}
      {board && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          {/* Cột Trái */}
          <div className="min-w-0 space-y-2.5">
            <p className="rounded-lg bg-[#FAF5EA] px-2.5 py-1 text-center text-[11px] font-bold uppercase tracking-wider text-[#8F2D22]">
              Cột A (Chọn 1 thẻ)
            </p>
            {board.leftCards.map((card) => {
              const isMatched = matchedLeftSet.has(card.token);
              const isSelected = selectedLeft === card.token;
              const isWrong = wrongFlash?.leftToken === card.token;
              return (
                <button
                  key={card.token}
                  type="button"
                  disabled={isMatched || checking}
                  onClick={() => handleSelectLeft(card.token)}
                  className={`flex min-h-[72px] w-full items-center justify-center rounded-2xl border-2 p-2.5 text-center text-xs font-semibold leading-snug break-words transition-all sm:min-h-[82px] sm:p-3.5 sm:text-sm ${
                    isMatched
                      ? "border-[#244F44]/30 bg-[#EDF5F2] text-[#244F44]/70 opacity-60 line-through"
                      : isWrong
                        ? "border-red-500 bg-red-50 text-red-800"
                        : isSelected
                          ? "border-[#8F2D22] bg-[#FAF2E8] text-[#8F2D22] ring-2 ring-[#8F2D22]/25"
                          : "border-[#E5DCCB] bg-[#FFFDF9] text-[#1C1917] hover:border-[#B8925A] active:scale-[0.98]"
                  }`}
                >
                  <span className="min-w-0 break-words">{card.text}</span>
                </button>
              );
            })}
          </div>

          {/* Cột Phải */}
          <div className="min-w-0 space-y-2.5">
            <p className="rounded-lg bg-[#EDF5F2] px-2.5 py-1 text-center text-[11px] font-bold uppercase tracking-wider text-[#244F44]">
              Cột B (Ghép khớp)
            </p>
            {board.rightCards.map((card) => {
              const isMatched = matchedRightSet.has(card.token);
              const isSelected = selectedRight === card.token;
              const isWrong = wrongFlash?.rightToken === card.token;
              return (
                <button
                  key={card.token}
                  type="button"
                  disabled={isMatched || checking}
                  onClick={() => handleSelectRight(card.token)}
                  className={`flex min-h-[72px] w-full items-center justify-center rounded-2xl border-2 p-2.5 text-center text-xs font-semibold leading-snug break-words transition-all sm:min-h-[82px] sm:p-3.5 sm:text-sm ${
                    isMatched
                      ? "border-[#244F44]/30 bg-[#EDF5F2] text-[#244F44]/70 opacity-60 line-through"
                      : isWrong
                        ? "border-red-500 bg-red-50 text-red-800"
                        : isSelected
                          ? "border-[#244F44] bg-[#EDF5F2] text-[#244F44] ring-2 ring-[#244F44]/25"
                          : "border-[#E5DCCB] bg-[#FFFDF9] text-[#1C1917] hover:border-[#244F44]/60 active:scale-[0.98]"
                  }`}
                >
                  <span className="min-w-0 break-words">{card.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function MatchLeaderboardCard({
  leaderboard,
  totalPairs,
  myId,
}: {
  leaderboard: LeaderboardEntry[];
  totalPairs: number;
  myId: string | null;
}) {
  return (
    <div className="editorial-card rounded-3xl p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Trophy className="h-5 w-5 text-[#B8925A]" />
        <h2 className="font-display text-lg font-bold text-[#1C1917]">
          Bảng vàng Tốc độ Ghép đôi ({leaderboard.length} bạn)
        </h2>
      </div>
      <div className="mt-4 space-y-2">
        {leaderboard.map((p, idx) => {
          const isMe = p.id === myId;
          return (
            <div
              key={p.id}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-sm ${
                isMe
                  ? "border-[#244F44] bg-[#EDF5F2]"
                  : "border-[#ECE3D3] bg-[#FFFDF9]"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="w-7 shrink-0 text-center font-bold text-[#57534E] tabular-nums">
                  {idx === 0
                    ? "🥇"
                    : idx === 1
                      ? "🥈"
                      : idx === 2
                        ? "🥉"
                        : `#${idx + 1}`}
                </span>
                <span className="shrink-0 text-lg">{p.avatar}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#1C1917]">
                    {p.nickname}
                    {isMe && (
                      <span className="ml-1.5 rounded-full bg-[#244F44] px-2 py-0.5 text-[10px] font-bold text-white">
                        Bạn
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-[#57534E] tabular-nums">
                    {p.correctCount}/{totalPairs} cặp
                    {typeof p.wrongAttempts === "number" && p.wrongAttempts > 0
                      ? ` • Sai ${p.wrongAttempts} (+${p.wrongAttempts * 3}s)`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right tabular-nums">
                {p.finished ? (
                  <p className="font-display text-base font-extrabold text-[#244F44]">
                    {formatMatchDuration(p.durationMs)}
                  </p>
                ) : (
                  <span className="rounded-full bg-[#FAF5EA] px-2.5 py-0.5 text-xs font-semibold text-[#8F2D22]">
                    Đang ghép...
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
