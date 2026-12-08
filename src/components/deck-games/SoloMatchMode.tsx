"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  formatMatchDuration,
  MATCH_WRONG_PENALTY_MS,
  type PairDeckItem,
} from "@/lib/game-deck";
import {
  buildSoloMatchBoard,
  playDeckSfx,
  type SoloMatchBoardData,
} from "@/lib/deck-study";

interface SoloMatchModeProps {
  items: PairDeckItem[];
  bestMatchMs: number | null;
  soundOn: boolean;
  onMarkItem: (itemId: string, isKnown: boolean, xpDelta: number) => void;
  onFinishRun: (result: { durationMs: number; xpEarned: number }) => boolean;
  onCelebrate: () => void;
}

export function SoloMatchMode({
  items,
  bestMatchMs,
  soundOn,
  onMarkItem,
  onFinishRun,
  onCelebrate,
}: SoloMatchModeProps) {
  const [phase, setPhase] = useState<"ready" | "playing" | "finished">("ready");
  const [board, setBoard] = useState<SoloMatchBoardData | null>(null);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [wrongFlash, setWrongFlash] = useState<{ left: string; right: string } | null>(
    null
  );
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [finalMs, setFinalMs] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [recentNote, setRecentNote] = useState<{
    front: string;
    back: string;
    note: string;
  } | null>(null);

  const startedAtRef = useRef<number>(0);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matchedSet = useMemo(() => new Set(matchedKeys), [matchedKeys]);
  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items]
  );

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
    };
  }, []);

  function startRun() {
    if (wrongTimerRef.current) {
      clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
    const built = buildSoloMatchBoard(items, Math.min(8, items.length));
    setBoard(built);
    setMatchedKeys([]);
    setSelectedLeft(null);
    setSelectedRight(null);
    setWrongFlash(null);
    setWrongAttempts(0);
    setElapsedMs(0);
    setFinalMs(0);
    setIsNewRecord(false);
    setRecentNote(null);
    startedAtRef.current = Date.now();
    setPhase("playing");
  }

  useEffect(() => {
    if (phase !== "playing") return;
    const id = setInterval(() => {
      setElapsedMs(Date.now() - startedAtRef.current);
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  function checkPair(leftKey: string, rightKey: string) {
    if (!board) return;
    const leftTile = board.leftTiles.find((t) => t.key === leftKey);
    const rightTile = board.rightTiles.find((t) => t.key === rightKey);
    if (!leftTile || !rightTile) return;

    const leftItem = itemById.get(leftTile.itemId);
    const rightItem = itemById.get(rightTile.itemId);
    const isDirectMatch = leftTile.itemId === rightTile.itemId;
    const isBackEquivalent =
      Boolean(leftItem) &&
      leftItem!.back.trim().toLowerCase() ===
        rightTile.text.trim().toLowerCase();
    const isFrontEquivalent =
      Boolean(rightItem) &&
      rightItem!.front.trim().toLowerCase() ===
        leftTile.text.trim().toLowerCase();

    if (isDirectMatch || isBackEquivalent || isFrontEquivalent) {
      const nextMatched = [...matchedKeys, leftKey, rightKey];
      setMatchedKeys(nextMatched);
      setRecentNote({
        front: leftTile.text,
        back: rightTile.text,
        note: leftTile.note,
      });
      onMarkItem(leftTile.itemId, true, 10);

      const pairedCount = nextMatched.length / 2;
      if (pairedCount >= board.totalPairs) {
        const rawTime = Math.max(500, Date.now() - startedAtRef.current);
        const totalWithPenalty = rawTime + wrongAttempts * MATCH_WRONG_PENALTY_MS;
        setFinalMs(totalWithPenalty);
        const broke = onFinishRun({
          durationMs: totalWithPenalty,
          xpEarned: 35,
        });
        setIsNewRecord(broke);
        setPhase("finished");
        playDeckSfx("victory", soundOn);
        onCelebrate();
      } else {
        playDeckSfx("correct", soundOn);
      }
    } else {
      playDeckSfx("wrong", soundOn);
      setWrongAttempts((w) => w + 1);
      setWrongFlash({ left: leftKey, right: rightKey });
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = setTimeout(() => {
        setWrongFlash(null);
        wrongTimerRef.current = null;
      }, 500);
    }

    setSelectedLeft(null);
    setSelectedRight(null);
  }

  function handleSelectLeft(key: string) {
    if (matchedSet.has(key)) return;
    if (selectedLeft === key) {
      setSelectedLeft(null);
      return;
    }
    setSelectedLeft(key);
    if (selectedRight) {
      checkPair(key, selectedRight);
    }
  }

  function handleSelectRight(key: string) {
    if (matchedSet.has(key)) return;
    if (selectedRight === key) {
      setSelectedRight(null);
      return;
    }
    setSelectedRight(key);
    if (selectedLeft) {
      checkPair(selectedLeft, key);
    }
  }

  if (phase === "ready") {
    return (
      <div className="editorial-card mx-auto max-w-2xl rounded-3xl p-6 text-center sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#244F44] text-white shadow-sm">
          <Layers className="h-7 w-7" />
        </div>
        <h3 className="font-display mt-3 text-2xl font-bold text-[#1C1917]">
          Ghép đôi Tự luyện Kỷ lục
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
          Đua tốc độ ghép{" "}
          <strong>{Math.min(8, items.length)} cặp thẻ</strong> nhanh nhất có thể
          — không cần mã PIN! Mỗi lần ghép nhầm cộng phạt <strong>+3 giây</strong>.
        </p>

        {bestMatchMs !== null && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#244F44]/25 bg-[#EDF5F2] px-3.5 py-1 text-xs font-bold text-[#244F44]">
            <Trophy className="h-3.5 w-3.5" />
            Kỷ lục nhanh nhất: {formatMatchDuration(bestMatchMs)}
          </div>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={startRun}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#244F44] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1B3D34]"
          >
            <Play className="h-4 w-4" />
            <span>Bấm giờ &amp; Bắt đầu ghép!</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === "finished") {
    const penaltyMs = wrongAttempts * MATCH_WRONG_PENALTY_MS;
    const rawMs = Math.max(0, finalMs - penaltyMs);
    return (
      <div className="editorial-card mx-auto max-w-2xl rounded-3xl p-6 text-center sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5F2] px-3.5 py-1 text-xs font-bold text-[#244F44]">
          <Sparkles className="h-3.5 w-3.5" />
          Hoàn thành ván Ghép đôi!
        </span>

        {isNewRecord && (
          <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-[#8F2D22]">
            ★ KỶ LỤC TỐC ĐỘ MỚI ★
          </p>
        )}

        <p className="font-display mt-2 text-4xl font-extrabold text-[#244F44] tabular-nums">
          {formatMatchDuration(finalMs)}
        </p>

        <p className="mt-1.5 text-xs text-[#57534E] tabular-nums">
          Thời gian thực: <strong>{formatMatchDuration(rawMs)}</strong>
          {wrongAttempts > 0 ? (
            <span className="ml-1.5 text-red-700">
              • Phạt sai {wrongAttempts} lần (+{wrongAttempts * 3}s)
            </span>
          ) : (
            <span className="ml-1.5 font-semibold text-[#244F44]">
              • Không sai lần nào!
            </span>
          )}
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={startRun}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#244F44] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#1B3D34]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Phá kỷ lục lượt nữa!</span>
          </button>
        </div>
      </div>
    );
  }

  if (!board) return null;
  const matchedPairsCount = matchedKeys.length / 2;
  const effectiveTimeMs = elapsedMs + wrongAttempts * MATCH_WRONG_PENALTY_MS;

  return (
    <div className="space-y-3.5">
      <div className="editorial-card rounded-2xl p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#244F44] tabular-nums">
            Đã ghép: {matchedPairsCount}/{board.totalPairs} cặp
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {wrongAttempts > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700 tabular-nums">
                <AlertTriangle className="h-3.5 w-3.5" />
                Sai {wrongAttempts} (+{wrongAttempts * 3}s)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-1 font-mono text-sm font-bold text-[#FFFDF9] tabular-nums">
              <Clock className="h-3.5 w-3.5 text-[#D4A44C]" />
              {formatMatchDuration(effectiveTimeMs)}
            </span>
          </div>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#ECE3D3]">
          <div
            className="h-full rounded-full bg-[#244F44] transition-all duration-300"
            style={{
              width: `${Math.round((matchedPairsCount / board.totalPairs) * 100)}%`,
            }}
          />
        </div>
      </div>

      {recentNote && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#244F44]/25 bg-[#EDF5F2] px-3.5 py-2 text-xs text-[#1C1917]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#244F44]" />
          <div className="min-w-0 flex-1 break-words">
            <strong className="text-[#244F44]">{recentNote.front}</strong> ↔{" "}
            <strong>{recentNote.back}</strong>
            {recentNote.note && (
              <span className="text-[#4A433C]"> — {recentNote.note}</span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
        <div className="min-w-0 space-y-2">
          <p className="rounded-lg bg-[#FAF5EA] px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wider text-[#8F2D22]">
            Cột A
          </p>
          {board.leftTiles.map((tile) => {
            const isMatched = matchedSet.has(tile.key);
            const isSelected = selectedLeft === tile.key;
            const isWrong = wrongFlash?.left === tile.key;
            return (
              <button
                key={tile.key}
                type="button"
                disabled={isMatched}
                onClick={() => handleSelectLeft(tile.key)}
                className={`flex min-h-[68px] w-full items-center justify-center rounded-2xl border-2 p-2.5 text-center text-xs font-semibold leading-snug break-words transition-all sm:min-h-[78px] sm:p-3 sm:text-sm ${
                  isMatched
                    ? "border-[#244F44]/30 bg-[#EDF5F2] text-[#244F44]/65 opacity-55 line-through"
                    : isWrong
                      ? "border-red-500 bg-red-50 text-red-800"
                      : isSelected
                        ? "border-[#8F2D22] bg-[#FAF2E8] text-[#8F2D22] ring-2 ring-[#8F2D22]/25"
                        : "border-[#E5DCCB] bg-[#FFFDF9] text-[#1C1917] hover:border-[#B8925A]"
                }`}
              >
                <span className="min-w-0 break-words">{tile.text}</span>
              </button>
            );
          })}
        </div>

        <div className="min-w-0 space-y-2">
          <p className="rounded-lg bg-[#EDF5F2] px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wider text-[#244F44]">
            Cột B
          </p>
          {board.rightTiles.map((tile) => {
            const isMatched = matchedSet.has(tile.key);
            const isSelected = selectedRight === tile.key;
            const isWrong = wrongFlash?.right === tile.key;
            return (
              <button
                key={tile.key}
                type="button"
                disabled={isMatched}
                onClick={() => handleSelectRight(tile.key)}
                className={`flex min-h-[68px] w-full items-center justify-center rounded-2xl border-2 p-2.5 text-center text-xs font-semibold leading-snug break-words transition-all sm:min-h-[78px] sm:p-3 sm:text-sm ${
                  isMatched
                    ? "border-[#244F44]/30 bg-[#EDF5F2] text-[#244F44]/65 opacity-55 line-through"
                    : isWrong
                      ? "border-red-500 bg-red-50 text-red-800"
                      : isSelected
                        ? "border-[#244F44] bg-[#EDF5F2] text-[#244F44] ring-2 ring-[#244F44]/25"
                        : "border-[#E5DCCB] bg-[#FFFDF9] text-[#1C1917] hover:border-[#244F44]/60"
                }`}
              >
                <span className="min-w-0 break-words">{tile.text}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
