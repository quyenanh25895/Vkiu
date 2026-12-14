"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, Loader2, Shield, Sparkles, User, Wand2 } from "lucide-react";
import { ALLOWED_SECONDS_PER_QUESTION, TEAM_PRESETS } from "@/lib/game";

const SUGGESTED_TOPICS = [
  "Truyện Kiều - Nguyễn Du",
  "Các biện pháp tu từ Tiếng Việt",
  "Vợ nhặt - Kim Lân",
  "Tây Tiến - Quang Dũng",
  "Lặng lẽ Sa Pa - Nguyễn Thành Long",
];

export function AiGameGenerator() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [difficulty, setDifficulty] = useState<
    "CO_BAN" | "TRUNG_BINH" | "NANG_CAO"
  >("TRUNG_BINH");
  const [questionCount, setQuestionCount] = useState(10);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(25);
  const [mode, setMode] = useState<"CLASSIC" | "TEAM_BATTLE" | "MILLIONAIRE">(
    "CLASSIC"
  );
  const [teamNames, setTeamNames] = useState(TEAM_PRESETS[0].names.join(", "));
  const [openRoomNow, setOpenRoomNow] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = topic.trim();
    if (trimmed.length < 3) {
      setError("Vui lòng nhập chủ đề (ít nhất 3 ký tự).");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/game/generate-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: trimmed,
          gradeLevel,
          difficulty,
          questionCount,
          secondsPerQuestion,
          mode,
          teamNames: mode === "TEAM_BATTLE" ? teamNames : "",
          openRoomNow,
        }),
      });

      let data: {
        error?: string;
        pinCode?: string | null;
        quizId?: string;
      } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = {};
      }

      if (!res.ok) {
        const fallbackMsg =
          res.status === 504
            ? "AI xử lý quá thời gian chờ. Vui lòng thử lại hoặc giảm số câu."
            : "Không thể tạo bộ câu hỏi bằng AI.";
        setError(data.error ?? fallbackMsg);
        setLoading(false);
        return;
      }

      if (data.pinCode) {
        router.push(`/quan-tri/game/${data.pinCode}`);
        router.refresh();
      } else if (data.quizId) {
        router.push(`/quan-tri/de-thi/${data.quizId}`);
        router.refresh();
      } else {
        setError("Phản hồi từ máy chủ không hợp lệ. Vui lòng thử lại.");
        setLoading(false);
      }
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
      setLoading(false);
    }
  }

  return (
    <div className="editorial-card min-w-0 rounded-2xl p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8F2D22] text-[#FFFDF9] shadow-xs">
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold text-[#1C1917]">
            AI tạo nhanh bộ câu hỏi Game
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E]">
            Nhập 1 chủ đề Ngữ văn — Gemini tự soạn câu trắc nghiệm có giải thích và mở phòng Cá nhân, Đấu tổ hoặc Ai là Triệu phú ngay.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="ai-game-topic"
            className="block text-xs font-semibold text-[#3A332C]"
          >
            Chủ đề hoặc tác phẩm *
          </label>
          <input
            id="ai-game-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="VD: Biện pháp tu từ ẩn dụ & hoán dụ, hoặc Truyện Kiều..."
            disabled={loading}
            maxLength={200}
            required
            className="mt-1.5 w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A39A8E] focus:border-[#8F2D22] focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGESTED_TOPICS.map((item) => (
              <button
                key={item}
                type="button"
                disabled={loading}
                onClick={() => setTopic(item)}
                className="rounded-full border border-[#E2D7C5] bg-[#F7F1E5] px-2.5 py-1 text-[11px] font-medium text-[#4A433C] transition-colors hover:border-[#8F2D22]/40 hover:text-[#8F2D22]"
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="min-w-0">
            <label
              htmlFor="ai-game-grade"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Khối lớp
            </label>
            <select
              id="ai-game-grade"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              disabled={loading}
              className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-2 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
            >
              <option value="">Chung</option>
              {["6", "7", "8", "9", "10", "11", "12"].map((g) => (
                <option key={g} value={g}>
                  Lớp {g}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ai-game-diff"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Độ khó
            </label>
            <select
              id="ai-game-diff"
              value={difficulty}
              onChange={(e) =>
                setDifficulty(
                  e.target.value as "CO_BAN" | "TRUNG_BINH" | "NANG_CAO"
                )
              }
              disabled={loading}
              className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-2 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
            >
              <option value="CO_BAN">Cơ bản</option>
              <option value="TRUNG_BINH">Trung bình</option>
              <option value="NANG_CAO">Nâng cao</option>
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ai-game-count"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Số câu
            </label>
            <select
              id="ai-game-count"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              disabled={loading}
              className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-2 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
            >
              {(mode === "MILLIONAIRE"
                ? [5, 8, 10, 12, 15]
                : [5, 8, 10, 12, 15, 20]
              ).map((n) => (
                <option key={n} value={n}>
                  {n} câu
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ai-game-sec"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Giây / câu
            </label>
            <select
              id="ai-game-sec"
              value={secondsPerQuestion}
              onChange={(e) => setSecondsPerQuestion(Number(e.target.value))}
              disabled={loading}
              className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-2 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
            >
              {ALLOWED_SECONDS_PER_QUESTION.map((s) => (
                <option key={s} value={s}>
                  {s} giây
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3A332C]">
          <input
            type="checkbox"
            checked={openRoomNow}
            onChange={(e) => setOpenRoomNow(e.target.checked)}
            disabled={loading}
            className="h-4 w-4 rounded border-[#C8B9A3] accent-[#8F2D22]"
          />
          <span>Mở phòng Đấu trường (sinh PIN + QR) ngay sau khi tạo xong</span>
        </label>

        {openRoomNow && (
          <>
            {/* Chọn chế độ thi đấu */}
            <div>
              <span className="block text-xs font-semibold text-[#3A332C]">
                Chế độ phòng chơi
              </span>
              <div className="mt-1.5 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setMode("CLASSIC")}
                  aria-pressed={mode === "CLASSIC"}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-xs font-bold transition-colors ${
                    mode === "CLASSIC"
                      ? "border-[#8F2D22] bg-[#FAF2E8] text-[#8F2D22]"
                      : "border-[#E5DCCB] bg-[#FFFDF9] text-[#57534E] hover:border-[#B8925A]"
                  }`}
                >
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span>Cá nhân</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setMode("TEAM_BATTLE")}
                  aria-pressed={mode === "TEAM_BATTLE"}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-xs font-bold transition-colors ${
                    mode === "TEAM_BATTLE"
                      ? "border-[#244F44] bg-[#EDF5F2] text-[#244F44]"
                      : "border-[#E5DCCB] bg-[#FFFDF9] text-[#57534E] hover:border-[#B8925A]"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span>Đấu tổ</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setMode("MILLIONAIRE");
                    if (questionCount > 15) setQuestionCount(15);
                  }}
                  aria-pressed={mode === "MILLIONAIRE"}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-xs font-bold transition-colors ${
                    mode === "MILLIONAIRE"
                      ? "border-[#9A6B2F] bg-[#FAF5EA] text-[#7A5221]"
                      : "border-[#E5DCCB] bg-[#FFFDF9] text-[#57534E] hover:border-[#B8925A]"
                  }`}
                >
                  <Crown className="h-3.5 w-3.5 shrink-0" />
                  <span>Triệu phú</span>
                </button>
              </div>
            </div>

            {mode === "MILLIONAIRE" && (
              <div className="rounded-xl border border-[#D8BE8D] bg-[#FAF5EA] p-3 text-xs text-[#7A5221]">
                <strong>Ai là Triệu phú Văn học:</strong> Tự động dựng thang 5–15
                bậc điểm, Mốc an toàn và 3 quyền trợ giúp (50:50, Hỏi cô AI,
                Vượt câu an toàn).
              </div>
            )}

            {mode === "TEAM_BATTLE" && (
              <div className="rounded-xl border border-[#244F44]/25 bg-[#F4F8F6] p-3.5">
                <label
                  htmlFor="ai-game-teams"
                  className="block text-xs font-semibold text-[#244F44]"
                >
                  Tên các đội (ngăn cách bằng dấu phẩy, 2–6 đội)
                </label>
                <input
                  id="ai-game-teams"
                  type="text"
                  value={teamNames}
                  onChange={(e) => setTeamNames(e.target.value)}
                  disabled={loading}
                  maxLength={300}
                  className="mt-1.5 w-full rounded-lg border border-[#C7D9D3] bg-white px-3 py-2 text-xs text-[#1C1917] focus:border-[#244F44] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TEAM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={loading}
                      onClick={() => setTeamNames(preset.names.join(", "))}
                      className="rounded-full border border-[#C7D9D3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#244F44] hover:bg-[#E7F2EE]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#8F2D22] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#732219] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>AI đang soạn {questionCount} câu hỏi...</span>
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              <span>Tạo bộ câu hỏi bằng AI</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
