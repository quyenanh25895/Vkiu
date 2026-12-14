"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Crown,
  ExternalLink,
  Feather,
  Flame,
  Layers,
  RefreshCw,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import {
  GAME_MODE_LABELS,
  type LeaderboardEntry,
  type TeamConfig,
  type TeamLeaderboardEntry,
} from "@/lib/game";
import { formatMatchDuration } from "@/lib/game-deck";

interface HostGameBoardProps {
  pinCode: string;
  mode: string;
  teams: TeamConfig[];
  initialTitle: string;
  initialStatus: string;
  secondsPerQuestion: number;
  totalQuestions: number;
  initialParticipantCount: number;
  initialLeaderboard: LeaderboardEntry[];
  initialTeamLeaderboard: TeamLeaderboardEntry[];
}

export function HostGameBoard({
  pinCode,
  mode,
  teams,
  initialTitle,
  initialStatus,
  secondsPerQuestion,
  totalQuestions,
  initialParticipantCount,
  initialLeaderboard,
  initialTeamLeaderboard,
}: HostGameBoardProps) {
  const [status, setStatus] = useState(initialStatus);
  const [questionTotal, setQuestionTotal] = useState(totalQuestions);
  const [participantCount, setParticipantCount] = useState(
    initialParticipantCount
  );
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);
  const [teamLeaderboard, setTeamLeaderboard] = useState<TeamLeaderboardEntry[]>(
    initialTeamLeaderboard
  );
  const [joinUrl, setJoinUrl] = useState(`/choi/${pinCode}`);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const teamColorMap = new Map(teams.map((t) => [t.name, t.color]));

  useEffect(() => {
    setStatus(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    const origin = window.location.origin;
    const fullUrl = `${origin}/choi/${pinCode}`;
    setJoinUrl(fullUrl);

    QRCode.toDataURL(fullUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#1C1917",
        light: "#FFFDF9",
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(""));
  }, [pinCode]);

  const fetchLatest = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await fetch(`/api/game/${pinCode}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        room: { status: string; totalQuestions: number };
        participantCount: number;
        leaderboard: LeaderboardEntry[];
        teamLeaderboard?: TeamLeaderboardEntry[];
      };
      setStatus(data.room.status);
      if (typeof data.room.totalQuestions === "number") {
        setQuestionTotal(data.room.totalQuestions);
      }
      setParticipantCount(data.participantCount);
      setLeaderboard(data.leaderboard);
      if (Array.isArray(data.teamLeaderboard)) {
        setTeamLeaderboard(data.teamLeaderboard);
      }
      setLastUpdated(
        new Date().toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      // Bỏ qua lỗi mạng tạm thời giữa các lần polling
    } finally {
      setRefreshing(false);
    }
  }, [pinCode]);

  useEffect(() => {
    if (status !== "OPEN") return;
    const timer = setInterval(() => {
      if (!document.hidden) {
        void fetchLatest();
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [status, fetchLatest]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  }

  const isMatchMode = mode === "MATCH_CARDS";
  const isPoemMode = mode === "POEM_FILL";
  const isMillionaireMode = mode === "MILLIONAIRE";
  const formattedPin = `${pinCode.slice(0, 3)} ${pinCode.slice(3)}`;
  const top3 = leaderboard.slice(0, 3);
  const maxTeamAvg = Math.max(
    1,
    ...teamLeaderboard.map((t) => t.averageScore)
  );

  return (
    <div className="space-y-6">
      {/* Thẻ trình chiếu mã PIN & QR */}
      <div className="editorial-card overflow-hidden rounded-2xl">
        <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_240px] lg:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  status === "OPEN"
                    ? "bg-[#244F44]/12 text-[#244F44]"
                    : "bg-[#57534E]/15 text-[#4A433C]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    status === "OPEN" ? "bg-[#244F44] animate-pulse" : "bg-[#78716C]"
                  }`}
                />
                {status === "OPEN" ? "Đang mở nhận người chơi" : "Phòng đã đóng"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B8925A]/60 bg-[#FAF5EA] px-3 py-1 text-xs font-bold text-[#8F2D22]">
                {mode === "TEAM_BATTLE" && <Shield className="h-3.5 w-3.5" />}
                {isMatchMode && <Layers className="h-3.5 w-3.5" />}
                {isPoemMode && <Feather className="h-3.5 w-3.5" />}
                {isMillionaireMode && <Crown className="h-3.5 w-3.5" />}
                {GAME_MODE_LABELS[mode] ?? mode}
              </span>
              <span className="rounded-full border border-[#E2D7C5] bg-[#F7F1E5] px-3 py-1 text-xs font-semibold text-[#4A433C]">
                {isMatchMode
                  ? `${questionTotal} cặp thẻ • Phạt +3s/lần sai`
                  : isPoemMode
                    ? `${questionTotal} câu thơ • ${secondsPerQuestion} giây/câu`
                    : isMillionaireMode
                      ? `${questionTotal} bậc Triệu phú • ${secondsPerQuestion} giây/câu`
                      : `${questionTotal} câu • ${secondsPerQuestion} giây/câu`}
              </span>
            </div>

            <h1 className="font-display mt-3 text-2xl font-bold text-[#1C1917] sm:text-3xl">
              {initialTitle}
            </h1>

            <p className="mt-2 text-sm text-[#57534E]">
              Hướng dẫn học sinh mở trang{" "}
              <span className="font-semibold text-[#8F2D22]">/choi</span> rồi nhập mã PIN hoặc quét mã QR bên cạnh:
            </p>

            <div className="mt-4 inline-flex max-w-full flex-col rounded-2xl border-2 border-[#B8925A]/70 bg-[#FAF5EA] px-4 py-3.5 sm:px-6 sm:py-4">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8F2D22]">
                MÃ PIN PHÒNG CHƠI
              </span>
              <span className="font-display mt-1 whitespace-nowrap text-3xl font-extrabold tracking-[0.14em] text-[#1C1917] tabular-nums min-[380px]:text-4xl sm:text-5xl sm:tracking-[0.18em]">
                {formattedPin}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#244F44] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1B3D34]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Đã sao chép link</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Sao chép link tham gia</span>
                  </>
                )}
              </button>

              <Link
                href={`/choi/${pinCode}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-4 py-2 text-sm font-semibold text-[#3A332C] transition-colors hover:bg-[#F7F1E5]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Mở màn hình chơi thử</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5DCCB] bg-[#FFFDF9] p-4 text-center">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={`Mã QR vào phòng ${pinCode}`}
                className="h-48 w-48 rounded-xl"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-xl bg-[#F7F1E5] text-xs text-[#78716C]">
                Đang tạo mã QR...
              </div>
            )}
            <p className="mt-2 text-xs font-semibold text-[#3A332C]">
              Quét QR để vào thẳng phòng
            </p>
          </div>
        </div>
      </div>

      {/* Bảng xếp hạng ĐỘI (khi ở chế độ TEAM_BATTLE) */}
      {mode === "TEAM_BATTLE" && teamLeaderboard.length > 0 && (
        <div className="editorial-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <Shield className="mt-0.5 h-5 w-5 shrink-0 text-[#8F2D22]" />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#1C1917]">
                  Bảng xếp hạng Các Đội (Trực tiếp)
                </h2>
                <p className="text-xs text-[#57534E]">
                  Xếp hạng công bằng theo <strong>Điểm trung bình mỗi thành viên</strong> (cập nhật 4 giây/lần).
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {teamLeaderboard.map((team, idx) => {
              const barPct =
                team.averageScore > 0
                  ? Math.max(8, Math.round((team.averageScore / maxTeamAvg) * 100))
                  : 0;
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
                  className="min-w-0 rounded-2xl border-2 bg-[#FFFDF9] p-4"
                  style={{ borderColor: `${team.color}44` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xl">{medal}</span>
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: team.color }}
                      />
                      <span className="truncate font-display text-base font-bold text-[#1C1917]">
                        {team.teamName}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#FAF5EA] px-2.5 py-0.5 text-xs font-semibold text-[#4A433C] tabular-nums">
                      {team.memberCount} bạn
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                        Điểm TB đội
                      </span>
                      <p
                        className="font-display text-2xl font-extrabold tabular-nums"
                        style={{ color: team.color }}
                      >
                        {team.averageScore.toLocaleString("vi-VN")}
                      </p>
                    </div>
                    <div className="text-right text-xs text-[#57534E] tabular-nums">
                      <p>Tổng: {team.totalScore.toLocaleString("vi-VN")} đ</p>
                      <p>
                        Xong: {team.finishedCount}/{team.memberCount}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: team.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bục vinh danh Top 3 cá nhân */}
      {top3.length > 0 && (
        <div className="editorial-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#B8925A]" />
            <h2 className="font-display text-lg font-bold text-[#1C1917]">
              Dẫn đầu cá nhân hiện tại (Top 3)
            </h2>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {top3.map((player, idx) => {
              const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : "🥉";
              const ringClass =
                idx === 0
                  ? "border-[#D4A44C] bg-[#FDF6E4]"
                  : idx === 1
                    ? "border-[#C5BEB2] bg-[#F8F6F1]"
                    : "border-[#CFA181] bg-[#FAF2EA]";
              const tColor = player.teamName
                ? teamColorMap.get(player.teamName)
                : undefined;
              return (
                <div
                  key={player.id}
                  className={`min-w-0 rounded-2xl border-2 p-4 ${ringClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0 text-2xl">{medal}</span>
                    {player.teamName ? (
                      <span
                        className="max-w-[140px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: tColor ?? "#8F2D22" }}
                      >
                        {player.teamName}
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold text-[#3A332C] tabular-nums">
                        Hạng #{idx + 1}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <span className="text-3xl">{player.avatar}</span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#1C1917]">
                        {player.nickname}
                      </p>
                      <p className="text-xs text-[#57534E]">
                        {isMatchMode
                          ? `Ghép ${player.correctCount}/${questionTotal} cặp`
                          : `Đúng ${player.correctCount}/${questionTotal} câu`}
                      </p>
                    </div>
                  </div>
                  <p className="font-display mt-3 text-2xl font-extrabold text-[#8F2D22] tabular-nums">
                    {isMatchMode
                      ? player.finished
                        ? formatMatchDuration(player.durationMs)
                        : "Đang ghép..."
                      : `${player.score.toLocaleString("vi-VN")} điểm`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bảng xếp hạng trực tiếp cá nhân */}
      <div className="editorial-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-[#244F44]" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                Bảng xếp hạng trực tiếp ({participantCount} lượt chơi)
              </h2>
              <p className="text-xs text-[#57534E]">
                {status === "OPEN"
                  ? "Tự động cập nhật mỗi 4 giây"
                  : "Phòng đã đóng — bấm Làm mới nếu muốn kiểm tra lại"}
                {lastUpdated ? ` • Cập nhật lúc ${lastUpdated}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchLatest()}
            disabled={refreshing}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Làm mới ngay</span>
          </button>
        </div>

        {leaderboard.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-8 text-center">
            <p className="font-medium text-[#3A332C]">
              Chưa có học sinh nào tham gia phòng này.
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              Chiếu mã PIN <strong>{formattedPin}</strong> hoặc gửi link cho học sinh — bảng điểm sẽ tự nhảy ngay khi có người vào!
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DCCB] text-xs uppercase tracking-wide text-[#57534E]">
                  <th className="py-2.5 pr-3">Hạng</th>
                  <th className="py-2.5 px-3">Người chơi</th>
                  {mode === "TEAM_BATTLE" && (
                    <th className="py-2.5 px-3">Đội</th>
                  )}
                  <th className="py-2.5 px-3">Tiến độ</th>
                  <th className="py-2.5 px-3 text-center">
                    {isMatchMode ? "Đã ghép" : "Đúng"}
                  </th>
                  <th className="py-2.5 px-3 text-center">
                    {isMatchMode ? "Lần sai" : "Chuỗi"}
                  </th>
                  <th className="py-2.5 pl-3 text-right">
                    {isMatchMode ? "Thành tích" : "Điểm"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7D8]">
                {leaderboard.map((p, index) => {
                  const pct =
                    questionTotal > 0
                      ? Math.min(
                          100,
                          Math.round((p.currentIndex / questionTotal) * 100)
                        )
                      : 0;
                  const tColor = p.teamName
                    ? teamColorMap.get(p.teamName)
                    : undefined;
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF6EE]/80">
                      <td className="py-3 pr-3 font-bold text-[#3A332C] tabular-nums">
                        {index === 0
                          ? "🥇 1"
                          : index === 1
                            ? "🥈 2"
                            : index === 2
                              ? "🥉 3"
                              : `#${index + 1}`}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{p.avatar}</span>
                          <span className="font-semibold text-[#1C1917]">
                            {p.nickname}
                          </span>
                        </div>
                      </td>
                      {mode === "TEAM_BATTLE" && (
                        <td className="py-3 px-3">
                          {p.teamName ? (
                            <span
                              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                              style={{ backgroundColor: tColor ?? "#8F2D22" }}
                            >
                              {p.teamName}
                            </span>
                          ) : (
                            <span className="text-xs text-[#8C8479]">—</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-[#ECE3D3]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                p.finished ? "bg-[#244F44]" : "bg-[#B8925A]"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-[#57534E] tabular-nums">
                            {p.finished
                              ? isMillionaireMode && p.currentIndex < questionTotal
                                ? `Dừng ở câu ${p.currentIndex + 1}`
                                : "Hoàn thành"
                              : `${p.currentIndex}/${questionTotal}`}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-[#244F44] tabular-nums">
                        {p.correctCount}/{questionTotal}
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums">
                        {isMatchMode ? (
                          typeof p.wrongAttempts === "number" && p.wrongAttempts > 0 ? (
                            <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                              {p.wrongAttempts} (+{p.wrongAttempts * 3}s)
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-[#244F44]">0</span>
                          )
                        ) : p.bestStreak >= 2 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                            <Flame className="h-3 w-3" />
                            {p.bestStreak}
                          </span>
                        ) : (
                          <span className="text-xs text-[#8C8479]">—</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right font-bold text-[#8F2D22] tabular-nums">
                        {isMatchMode
                          ? p.finished
                            ? formatMatchDuration(p.durationMs)
                            : "Đang ghép..."
                          : p.score.toLocaleString("vi-VN")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
