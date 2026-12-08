"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Disc3,
  Eye,
  EyeOff,
  HelpCircle,
  RotateCcw,
  Shuffle,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { playGameSound } from "@/lib/game-sound";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";

export interface WheelClassOption {
  id: string;
  name: string;
  students: Array<{ id: string; fullName: string }>;
}

export interface WheelQuestionItem {
  id: string;
  contentMarkdown: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string;
  explanationMarkdown: string;
}

export interface WheelQuizOption {
  id: string;
  title: string;
  questions: WheelQuestionItem[];
}

interface RosterEntry {
  key: string;
  name: string;
}

interface ClassWheelSpinnerProps {
  classes: WheelClassOption[];
  quizzes: WheelQuizOption[];
}

const SLICE_COLORS = [
  "#8F2D22",
  "#244F44",
  "#9A6B2F",
  "#3B4D7A",
  "#6D3B6E",
  "#1F6E78",
  "#A64B2A",
  "#4A6741",
];

function drawWheel(
  canvas: HTMLCanvasElement,
  entries: RosterEntry[],
  rotationRad: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const cssSize = Math.round(canvas.clientWidth) || 300;
  const pixelSize = Math.round(cssSize * dpr);
  if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
    canvas.width = pixelSize;
    canvas.height = pixelSize;
  }

  ctx.save();
  ctx.setTransform(pixelSize / cssSize, 0, 0, pixelSize / cssSize, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);

  const cx = cssSize / 2;
  const cy = cssSize / 2;
  const radius = cssSize / 2 - 10;

  if (entries.length === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#F1E9DA";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#B8925A";
    ctx.stroke();

    ctx.fillStyle = "#57534E";
    ctx.font = "600 13px 'Be Vietnam Pro', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Chưa có tên học sinh", cx, cy);
    ctx.restore();
    return;
  }

  const sliceAngle = (Math.PI * 2) / entries.length;

  for (let i = 0; i < entries.length; i++) {
    const startAngle = rotationRad + i * sliceAngle;
    const endAngle = startAngle + sliceAngle;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = SLICE_COLORS[i % SLICE_COLORS.length];
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFDF9";
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(startAngle + sliceAngle / 2);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFDF9";

    const fontSize =
      entries.length > 24
        ? 10
        : entries.length > 16
          ? 11
          : entries.length > 10
            ? 12
            : 14;
    ctx.font = `700 ${fontSize}px 'Be Vietnam Pro', sans-serif`;

    const rawLabel = entries[i].name;
    const maxChars = entries.length > 18 ? 14 : 18;
    const label =
      rawLabel.length > maxChars
        ? `${rawLabel.slice(0, maxChars - 1)}…`
        : rawLabel;

    ctx.fillText(label, radius - 14, 0);
    ctx.restore();
  }

  // Viền ngoài mạ vàng cổ điển
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#B8925A";
  ctx.stroke();

  // Tâm vòng quay
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFDF9";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#8F2D22";
  ctx.stroke();

  ctx.fillStyle = "#8F2D22";
  ctx.font = "700 11px 'Be Vietnam Pro', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("QUAY", cx, cy);

  ctx.restore();
}

export function ClassWheelSpinner({
  classes,
  quizzes,
}: ClassWheelSpinnerProps) {
  const [sourceMode, setSourceMode] = useState<"CLASS" | "CUSTOM">(
    classes.length > 0 ? "CLASS" : "CUSTOM"
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(
    classes[0]?.id ?? ""
  );
  const [customText, setCustomText] = useState(
    "Nguyễn Minh Khôi\nTrần Thảo Vy\nLê Gia Huy\nPhạm Bảo Ngọc\nHoàng Quốc Anh\nVũ Khánh Linh"
  );
  const [excludeCalled, setExcludeCalled] = useState(true);
  const [calledEntries, setCalledEntries] = useState<RosterEntry[]>([]);
  const [winner, setWinner] = useState<RosterEntry | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [muted, setMuted] = useState(false);

  // Giữ snapshot mảng đang hiển thị trên Canvas để người vừa trúng vẫn nằm đúng dưới kim chỉ
  const [displaySnapshot, setDisplaySnapshot] = useState<RosterEntry[] | null>(
    null
  );

  // Tùy chọn bốc câu hỏi thử thách cho học sinh vừa trúng vòng quay
  const [selectedQuizId, setSelectedQuizId] = useState<string>(
    quizzes[0]?.id ?? ""
  );
  const [activeQuestion, setActiveQuestion] =
    useState<WheelQuestionItem | null>(null);
  const [usedQuestionIds, setUsedQuestionIds] = useState<string[]>([]);
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<number>(0);
  const animFrameRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // Chỉ hủy animation frame khi component unmount (không bị hủy giữa chừng do đổi state)
  useEffect(() => {
    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const fullRoster = useMemo<RosterEntry[]>(() => {
    if (sourceMode === "CLASS") {
      const cls = classes.find((c) => c.id === selectedClassId);
      return cls
        ? cls.students.map((s) => ({ key: s.id, name: s.fullName }))
        : [];
    }
    return customText
      .split(/\r?\n/)
      .map((line, idx) => ({ key: `custom-${idx}`, name: line.trim() }))
      .filter((entry) => entry.name.length > 0)
      .slice(0, 80);
  }, [sourceMode, classes, selectedClassId, customText]);

  const nextSpinPool = useMemo<RosterEntry[]>(() => {
    if (!excludeCalled || calledEntries.length === 0) return fullRoster;
    const calledKeySet = new Set(calledEntries.map((e) => e.key));
    return fullRoster.filter((entry) => !calledKeySet.has(entry.key));
  }, [fullRoster, excludeCalled, calledEntries]);

  const wheelEntries = displaySnapshot ?? nextSpinPool;

  const resetRound = useCallback(() => {
    setWinner(null);
    setDisplaySnapshot(null);
    setActiveQuestion(null);
    setRevealAnswer(false);
    setCountdown(null);
  }, []);

  // Vẽ lại canvas khi mảng hiển thị thay đổi (trừ lúc đang trong animation)
  useEffect(() => {
    if (spinning || !canvasRef.current) return;
    drawWheel(canvasRef.current, wheelEntries, rotationRef.current);
  }, [wheelEntries, spinning]);

  useEffect(() => {
    const onResize = () => {
      if (!spinning && canvasRef.current) {
        drawWheel(canvasRef.current, wheelEntries, rotationRef.current);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [wheelEntries, spinning]);

  // Đồng hồ đếm ngược 20s cho câu hỏi thử thách (tự dừng khi đã bật đáp án)
  useEffect(() => {
    if (countdown === null || countdown <= 0 || revealAnswer) return;
    const timer = setTimeout(() => {
      const next = countdown - 1;
      setCountdown(next);
      if (next > 0 && next <= 3) {
        playGameSound("tick", mutedRef.current);
      } else if (next === 0) {
        playGameSound("wrong", mutedRef.current);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown, revealAnswer]);

  const handleSpin = useCallback(() => {
    if (spinning || nextSpinPool.length === 0) return;

    const spinPool = [...nextSpinPool];
    setDisplaySnapshot(spinPool);
    setSpinning(true);
    setWinner(null);
    setActiveQuestion(null);
    setRevealAnswer(false);
    setCountdown(null);

    const n = spinPool.length;
    const sliceAngle = (Math.PI * 2) / n;
    const pickedIndex = Math.floor(Math.random() * n);
    const pickedEntry = spinPool[pickedIndex];

    // Mũi tên chỉ ở đỉnh trên cùng (-PI/2)
    const pointerAngle = -Math.PI / 2;
    const jitter = (Math.random() - 0.5) * sliceAngle * 0.65;
    const targetSliceCenter = pickedIndex * sliceAngle + sliceAngle / 2;
    const baseTarget = pointerAngle - targetSliceCenter + jitter;

    const currentRot = rotationRef.current;
    const extraSpins = (5 + Math.floor(Math.random() * 3)) * Math.PI * 2;
    const normalizedDelta =
      (((baseTarget - currentRot) % (Math.PI * 2)) + Math.PI * 2) %
      (Math.PI * 2);
    const targetRot = currentRot + extraSpins + normalizedDelta;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const finishSpin = () => {
      rotationRef.current = targetRot % (Math.PI * 2);
      if (canvasRef.current) {
        drawWheel(canvasRef.current, spinPool, rotationRef.current);
      }
      setWinner(pickedEntry);
      setSpinning(false);
      playGameSound("finish", mutedRef.current);
      if (excludeCalled) {
        setCalledEntries((prev) =>
          prev.some((item) => item.key === pickedEntry.key)
            ? prev
            : [...prev, pickedEntry]
        );
      }
    };

    if (reducedMotion) {
      finishSpin();
      return;
    }

    const durationMs = 4200;
    const startTime = performance.now();
    let lastSegment = -1;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = currentRot + (targetRot - currentRot) * eased;
      rotationRef.current = cur;

      if (canvasRef.current) {
        drawWheel(canvasRef.current, spinPool, cur);
      }

      const rel =
        (((pointerAngle - cur) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const seg = Math.floor(rel / sliceAngle);
      if (seg !== lastSegment) {
        lastSegment = seg;
        playGameSound("tick", mutedRef.current);
      }

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        finishSpin();
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  }, [spinning, nextSpinPool, excludeCalled]);

  const handleDrawQuestion = useCallback(() => {
    const quiz = quizzes.find((q) => q.id === selectedQuizId);
    if (!quiz || quiz.questions.length === 0) return;

    const remaining = quiz.questions.filter(
      (q) => !usedQuestionIds.includes(q.id)
    );
    const pool = remaining.length > 0 ? remaining : quiz.questions;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    setActiveQuestion(picked);
    setRevealAnswer(false);
    setCountdown(20);
    setUsedQuestionIds((prev) =>
      remaining.length === 0 ? [picked.id] : [...prev, picked.id]
    );
  }, [quizzes, selectedQuizId, usedQuestionIds]);

  const selectedQuiz = quizzes.find((q) => q.id === selectedQuizId);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      {/* Cột trái: Vòng quay & Kết quả trình chiếu */}
      <div className="editorial-card min-w-0 overflow-hidden rounded-2xl">
        <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
        <div className="p-4 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1C1917]">
                Vòng quay Nhân phẩm &amp; Thử thách
              </h2>
              <p className="text-xs text-[#57534E]">
                Còn <strong>{nextSpinPool.length}</strong> / {fullRoster.length} học sinh chưa gọi ở lượt tới
              </p>
            </div>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
            >
              {muted ? (
                <>
                  <VolumeX className="h-4 w-4" />
                  <span>Đang tắt tiếng</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  <span>Âm thanh</span>
                </>
              )}
            </button>
          </div>

          {/* Khu vực Canvas Vòng quay */}
          <div className="mt-6 flex flex-col items-center">
            <div className="relative flex w-full flex-col items-center">
              {/* Kim chỉ ở đỉnh trên */}
              <div
                aria-hidden="true"
                className="z-10 -mb-3 h-0 w-0 border-x-[14px] border-t-[24px] border-x-transparent border-t-[#8F2D22] drop-shadow-sm"
              />
              <canvas
                ref={canvasRef}
                onClick={handleSpin}
                className={`aspect-square w-full max-w-[300px] select-none sm:max-w-[380px] ${
                  spinning || nextSpinPool.length === 0
                    ? "cursor-not-allowed"
                    : "cursor-pointer"
                }`}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleSpin}
                disabled={spinning || nextSpinPool.length === 0}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#8F2D22] px-7 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#732219] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Disc3
                  className={`h-5 w-5 ${spinning ? "animate-spin" : ""}`}
                />
                <span>
                  {spinning
                    ? "Đang quay..."
                    : nextSpinPool.length === 0
                      ? "Đã gọi hết danh sách"
                      : "Quay chọn học sinh!"}
                </span>
              </button>

              {calledEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCalledEntries([]);
                    resetRound();
                  }}
                  disabled={spinning}
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-[#D8CCB8] bg-[#FFFDF9] px-4 py-2.5 text-sm font-semibold text-[#3A332C] hover:bg-[#F7F1E5] disabled:opacity-55"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Khôi phục ({calledEntries.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Bảng xướng tên học sinh trúng vòng quay */}
          {winner && (
            <div className="mt-6 rounded-2xl border-2 border-[#B8925A] bg-[#FDF6E4] p-5 text-center">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#8F2D22]">
                <Sparkles className="h-4 w-4" />
                Xin mời học sinh
              </p>
              <p className="font-display mt-1.5 break-words text-3xl font-extrabold text-[#1C1917] sm:text-4xl">
                {winner.name}
              </p>

              {selectedQuiz && selectedQuiz.questions.length > 0 && (
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDrawQuestion}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#244F44] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1B3D34]"
                  >
                    <HelpCircle className="h-4 w-4" />
                    <span>
                      {activeQuestion
                        ? "Bốc câu hỏi thử thách khác"
                        : "Bốc 1 câu hỏi thử thách"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Thẻ câu hỏi thử thách trình chiếu cho cả lớp */}
          {activeQuestion && winner && (
            <div className="mt-5 rounded-2xl border-2 border-[#244F44]/35 bg-[#FFFDF9] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE3D3] pb-3">
                <span className="inline-flex min-w-0 items-center gap-1.5 break-words text-xs font-bold uppercase tracking-wider text-[#244F44]">
                  <HelpCircle className="h-4 w-4 shrink-0" />
                  <span>Câu hỏi thử thách cho {winner.name}</span>
                </span>

                <div className="flex items-center gap-2">
                  {countdown !== null && !revealAnswer && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                        countdown <= 5
                          ? "bg-red-100 text-red-700"
                          : "bg-[#FAF5EA] text-[#1C1917]"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {countdown}s
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRevealAnswer((r) => {
                        const next = !r;
                        if (next) setCountdown(null);
                        return next;
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#EFE6D7]"
                  >
                    {revealAnswer ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Ẩn đáp án</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Hiện đáp án</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-4 text-lg font-semibold text-[#1C1917]">
                <MarkdownRenderer
                  content={activeQuestion.contentMarkdown}
                  className="[&_p:last-child]:mb-0"
                />
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {(
                  [
                    ["A", activeQuestion.optionA],
                    ["B", activeQuestion.optionB],
                    ["C", activeQuestion.optionC],
                    ["D", activeQuestion.optionD],
                  ] as const
                )
                  .filter(([, text]) => text.trim().length > 0)
                  .map(([key, text]) => {
                    const isRight =
                      revealAnswer &&
                      activeQuestion.correctOption.trim().toUpperCase() === key;
                    return (
                      <div
                        key={key}
                        className={`flex min-w-0 items-start gap-2.5 rounded-xl border-2 p-3 text-sm font-medium ${
                          isRight
                            ? "border-emerald-600 bg-emerald-50 text-emerald-950"
                            : "border-[#E5DCCB] bg-[#FAF6EE] text-[#1C1917]"
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            isRight
                              ? "bg-emerald-700 text-white"
                              : "bg-[#8F2D22] text-white"
                          }`}
                        >
                          {key}
                        </span>
                        <span className="min-w-0 break-words pt-0.5">{text}</span>
                      </div>
                    );
                  })}
              </div>

              {revealAnswer && activeQuestion.explanationMarkdown && (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm">
                  <p className="mb-1 inline-flex items-center gap-1 text-xs font-bold uppercase text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Giải thích
                  </p>
                  <MarkdownRenderer
                    content={activeQuestion.explanationMarkdown}
                    className="[&_p:last-child]:mb-0"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Cột phải: Cấu hình lớp & danh sách học sinh */}
      <div className="min-w-0 space-y-4">
        <div className="editorial-card rounded-2xl p-5">
          <h3 className="font-display flex items-center gap-2 text-base font-bold text-[#1C1917]">
            <Users className="h-4 w-4 text-[#8F2D22]" />
            Nguồn danh sách học sinh
          </h3>

          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F1E9DA] p-1">
            <button
              type="button"
              disabled={spinning}
              onClick={() => {
                setSourceMode("CLASS");
                setCalledEntries([]);
                resetRound();
              }}
              className={`rounded-lg py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                sourceMode === "CLASS"
                  ? "bg-white text-[#8F2D22] shadow-2xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              Theo lớp học
            </button>
            <button
              type="button"
              disabled={spinning}
              onClick={() => {
                setSourceMode("CUSTOM");
                setCalledEntries([]);
                resetRound();
              }}
              className={`rounded-lg py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                sourceMode === "CUSTOM"
                  ? "bg-white text-[#8F2D22] shadow-2xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              Danh sách tự nhập
            </button>
          </div>

          {sourceMode === "CLASS" ? (
            <div className="mt-3.5">
              {classes.length === 0 ? (
                <p className="rounded-xl bg-[#FAF6EE] p-3 text-xs text-[#57534E]">
                  Chưa có lớp học nào có học sinh. Chuyển sang tab{" "}
                  <strong>Danh sách tự nhập</strong> để dán tên học sinh nhanh.
                </p>
              ) : (
                <>
                  <label
                    htmlFor="wheel-class-select"
                    className="block text-xs font-semibold text-[#3A332C]"
                  >
                    Chọn lớp học
                  </label>
                  <select
                    id="wheel-class-select"
                    disabled={spinning}
                    value={selectedClassId}
                    onChange={(e) => {
                      setSelectedClassId(e.target.value);
                      setCalledEntries([]);
                      resetRound();
                    }}
                    className="mt-1.5 w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2.5 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none disabled:opacity-55"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.students.length} học sinh)
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          ) : (
            <div className="mt-3.5">
              <label
                htmlFor="wheel-custom-names"
                className="block text-xs font-semibold text-[#3A332C]"
              >
                Mỗi dòng 1 tên học sinh (tối đa 80)
              </label>
              <textarea
                id="wheel-custom-names"
                rows={6}
                disabled={spinning}
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setDisplaySnapshot(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-xs leading-relaxed text-[#1C1917] focus:border-[#8F2D22] focus:outline-none disabled:opacity-55"
              />
            </div>
          )}

          <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3A332C]">
            <input
              type="checkbox"
              disabled={spinning}
              checked={excludeCalled}
              onChange={(e) => {
                setExcludeCalled(e.target.checked);
                setDisplaySnapshot(null);
              }}
              className="h-4 w-4 rounded border-[#C8B9A3] accent-[#8F2D22]"
            />
            <span>Không gọi trùng học sinh đã quay</span>
          </label>
        </div>

        {/* Gắn bộ câu hỏi thử thách */}
        <div className="editorial-card rounded-2xl p-5">
          <h3 className="font-display flex items-center gap-2 text-base font-bold text-[#1C1917]">
            <Shuffle className="h-4 w-4 text-[#244F44]" />
            Câu hỏi thử thách đi kèm
          </h3>
          <p className="mt-1 text-xs text-[#57534E]">
            Chọn sẵn 1 đề trắc nghiệm để sau khi quay trúng tên em nào, cô có thể bấm bốc ngay 1 câu hỏi chiếu lên bảng.
          </p>

          {quizzes.length === 0 ? (
            <p className="mt-3 rounded-xl bg-[#FAF6EE] p-3 text-xs text-[#57534E]">
              Chưa có đề trắc nghiệm nào trong kho.
            </p>
          ) : (
            <select
              aria-label="Chọn bộ câu hỏi thử thách"
              value={selectedQuizId}
              onChange={(e) => {
                setSelectedQuizId(e.target.value);
                setUsedQuestionIds([]);
                setActiveQuestion(null);
                setRevealAnswer(false);
                setCountdown(null);
              }}
              className="mt-3 w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2.5 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
            >
              <option value="">— Không gắn câu hỏi —</option>
              {quizzes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title} ({q.questions.length} câu)
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Danh sách đã gọi */}
        {calledEntries.length > 0 && (
          <div className="editorial-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
                Đã gọi trong buổi ({calledEntries.length})
              </h3>
              <button
                type="button"
                disabled={spinning}
                onClick={() => {
                  setCalledEntries([]);
                  resetRound();
                }}
                className="text-xs font-semibold text-[#8F2D22] hover:underline disabled:opacity-50"
              >
                Xóa lịch sử
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {calledEntries.map((entry, idx) => (
                <span
                  key={entry.key}
                  className="rounded-full border border-[#E5DCCB] bg-[#FAF6EE] px-2.5 py-1 text-xs font-medium text-[#3A332C]"
                >
                  {idx + 1}. {entry.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
