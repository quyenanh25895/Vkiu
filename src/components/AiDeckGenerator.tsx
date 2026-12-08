"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { useAdminToast } from "@/components/AdminToastProvider";

const SUGGESTED_DECK_TOPICS = [
  "Tác phẩm & Tác giả Ngữ văn 9",
  "Các biện pháp tu từ Tiếng Việt",
  "Tác phẩm & Tác giả Ngữ văn 12",
  "Nhân vật tiêu biểu Văn học hiện đại",
  "Thuật ngữ Lý luận Văn học cơ bản",
];

type DeckStyle =
  | "TAC_PHAM_TAC_GIA"
  | "BIEN_PHAP_TU_TU"
  | "NHAN_VAT_CHI_TIET"
  | "KIEN_THUC_CHUNG";

export function AiDeckGenerator() {
  const router = useRouter();
  const { notify } = useAdminToast();
  const [topic, setTopic] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [style, setStyle] = useState<DeckStyle>("TAC_PHAM_TAC_GIA");
  const [pairCount, setPairCount] = useState(10);
  const [isPublic, setIsPublic] = useState(true);
  const [openMatchRoomNow, setOpenMatchRoomNow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = topic.trim();
    if (trimmed.length < 3) {
      setError("Vui lòng nhập chủ đề bộ thẻ (ít nhất 3 ký tự).");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/game/generate-deck-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: trimmed,
          gradeLevel,
          style,
          pairCount,
          isPublic,
          openMatchRoomNow,
        }),
      });

      let data: {
        error?: string;
        deckId?: string;
        title?: string;
        itemCount?: number;
        pinCode?: string | null;
      } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = {};
      }

      if (!res.ok) {
        const fallbackMsg =
          res.status === 504
            ? "AI xử lý quá thời gian chờ. Vui lòng thử lại hoặc giảm số cặp thẻ."
            : "Không thể tạo bộ thẻ bằng AI.";
        setError(data.error ?? fallbackMsg);
        setLoading(false);
        return;
      }

      notify({
        type: "success",
        message: `Đã tạo bộ thẻ "${data.title ?? trimmed}" (${data.itemCount ?? pairCount} cặp thẻ)!`,
      });
      setTopic("");
      setLoading(false);

      if (data.pinCode) {
        router.push(`/quan-tri/game/${data.pinCode}`);
      } else {
        router.refresh();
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
            AI tạo nhanh Bộ Thẻ (Flashcards &amp; Ghép đôi)
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E]">
            Nhập 1 chủ đề Ngữ văn — Gemini tự soạn cặp thẻ khớp 1-1 kèm ghi chú ôn thi, lưu ngay vào kho để vừa lật Flashcards vừa mở phòng Ghép đôi.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="min-w-0">
          <label
            htmlFor="ai-deck-topic"
            className="block text-xs font-semibold text-[#3A332C]"
          >
            Chủ đề bộ thẻ *
          </label>
          <input
            id="ai-deck-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="VD: Tác phẩm & Tác giả Ngữ văn 9, hoặc Biện pháp tu từ..."
            disabled={loading}
            maxLength={200}
            required
            className="mt-1.5 w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#A39A8E] focus:border-[#8F2D22] focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGESTED_DECK_TOPICS.map((item) => (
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="min-w-0">
            <label
              htmlFor="ai-deck-style"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Kiểu ghép cặp
            </label>
            <select
              id="ai-deck-style"
              value={style}
              onChange={(e) => setStyle(e.target.value as DeckStyle)}
              disabled={loading}
              className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-2 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
            >
              <option value="TAC_PHAM_TAC_GIA">Tác phẩm ↔ Tác giả</option>
              <option value="BIEN_PHAP_TU_TU">Câu thơ ↔ Biện pháp tu từ</option>
              <option value="NHAN_VAT_CHI_TIET">Nhân vật ↔ Chi tiết</option>
              <option value="KIEN_THUC_CHUNG">Khái niệm ↔ Giải thích</option>
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="ai-deck-grade"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Khối lớp
            </label>
            <select
              id="ai-deck-grade"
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
              htmlFor="ai-deck-count"
              className="block text-xs font-semibold text-[#3A332C]"
            >
              Số cặp thẻ
            </label>
            <select
              id="ai-deck-count"
              value={pairCount}
              onChange={(e) => setPairCount(Number(e.target.value))}
              disabled={loading}
              className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-2.5 py-2 text-sm text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
            >
              {[6, 8, 10, 12, 15].map((n) => (
                <option key={n} value={n}>
                  {n} cặp thẻ
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3A332C]">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              disabled={loading}
              className="h-4 w-4 rounded border-[#C8B9A3] accent-[#244F44]"
            />
            <span>Công khai cho học sinh tự ôn Flashcards tại trang /choi</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3A332C]">
            <input
              type="checkbox"
              checked={openMatchRoomNow}
              onChange={(e) => setOpenMatchRoomNow(e.target.checked)}
              disabled={loading}
              className="h-4 w-4 rounded border-[#C8B9A3] accent-[#8F2D22]"
            />
            <span>Mở ngay phòng Ghép đôi Thần tốc (sinh mã PIN 6 số) sau khi tạo</span>
          </label>
        </div>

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
              <span>Gemini đang soạn {pairCount} cặp thẻ...</span>
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              <span>
                {openMatchRoomNow
                  ? "Tạo bộ thẻ AI & Mở phòng Ghép đôi ngay"
                  : "Tạo bộ thẻ AI & Lưu vào Kho"}
              </span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
