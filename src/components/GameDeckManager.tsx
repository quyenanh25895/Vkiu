"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ClipboardPaste,
  ExternalLink,
  Feather,
  Globe,
  Layers,
  Lock,
  Pencil,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  createDeckGameRoom,
  createGameDeck,
  createPoemFillDeck,
  deleteGameDeck,
  toggleGameDeckPublic,
  updateGameDeck,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { useAdminToast } from "@/components/AdminToastProvider";
import {
  ALLOWED_MATCH_PAIR_COUNTS,
  ALLOWED_POEM_FILL_SECONDS,
  countTemplateBlanks,
  MIN_PAIR_DECK_ITEMS,
  MIN_POEM_FILL_ITEMS,
  type PairDeckItem,
  type PoemFillItem,
} from "@/lib/game-deck";

export interface ManagedGameDeck {
  id: string;
  title: string;
  deckType: string;
  targetGrade: string;
  description: string;
  isPublic: boolean;
  items: PairDeckItem[];
  poemItems?: PoemFillItem[];
  roomCount: number;
  createdAtIso: string;
}

interface EditableRow {
  id: string;
  front: string;
  back: string;
  note: string;
}

function makeEmptyRows(count = 4): EditableRow[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `new_${idx + 1}_${Date.now()}`,
    front: "",
    back: "",
    note: "",
  }));
}

function parseBulkLines(raw: string): EditableRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: EditableRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Hỗ trợ tách bằng | hoặc tab hoặc " - " / " — " / " : "
    let parts = line.split(/\s*\|\s*/);
    if (parts.length < 2) {
      parts = line.split("\t");
    }
    if (parts.length < 2) {
      parts = line.split(/\s+[—–-]\s+/);
    }
    if (parts.length < 2) continue;

    const front = (parts[0] ?? "").trim();
    const back = (parts[1] ?? "").trim();
    const note = parts.slice(2).join(" | ").trim();
    if (!front || !back) continue;
    rows.push({
      id: `bulk_${i + 1}_${Date.now()}`,
      front,
      back,
      note,
    });
  }
  return rows;
}

function DeckFormFields({
  title,
  setTitle,
  targetGrade,
  setTargetGrade,
  description,
  setDescription,
  isPublic,
  setIsPublic,
  rows,
  setRows,
  idPrefix,
}: {
  title: string;
  setTitle: (v: string) => void;
  targetGrade: string;
  setTargetGrade: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  isPublic: boolean;
  setIsPublic: (v: boolean) => void;
  rows: EditableRow[];
  setRows: React.Dispatch<React.SetStateAction<EditableRow[]>>;
  idPrefix: string;
}) {
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);

  function updateRow(idx: number, patch: Partial<EditableRow>) {
    setRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  }

  function addRow() {
    setRows((prev) => [
      ...prev,
      {
        id: `row_${prev.length + 1}_${Date.now()}`,
        front: "",
        back: "",
        note: "",
      },
    ]);
  }

  function removeRow(idx: number) {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  function applyBulkPaste() {
    const parsed = parseBulkLines(bulkText);
    if (parsed.length === 0) {
      setBulkMessage(
        "Chưa tách được dòng nào. Hãy nhập mỗi dòng dạng: Mặt trước | Mặt sau | Ghi chú (tùy chọn)."
      );
      return;
    }
    setRows((prev) => {
      const nonEmpty = prev.filter((r) => r.front.trim() || r.back.trim());
      return [...nonEmpty, ...parsed].slice(0, 30);
    });
    setBulkText("");
    setShowBulkPaste(false);
    setBulkMessage(null);
  }

  const validCount = rows.filter(
    (r) => r.front.trim().length > 0 && r.back.trim().length > 0
  ).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="min-w-0 sm:col-span-2">
          <label
            htmlFor={`${idPrefix}-title`}
            className="block text-xs font-semibold text-[#3A332C]"
          >
            Tên bộ thẻ *
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Tác phẩm & Tác giả Ngữ văn 9 (HK1)"
            className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-grade`}
            className="block text-xs font-semibold text-[#3A332C]"
          >
            Khối lớp
          </label>
          <select
            id={`${idPrefix}-grade`}
            value={targetGrade}
            onChange={(e) => setTargetGrade(e.target.value)}
            className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
          >
            <option value="">Chung</option>
            {["6", "7", "8", "9", "10", "11", "12"].map((g) => (
              <option key={g} value={g}>
                Lớp {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-desc`}
          className="block text-xs font-semibold text-[#3A332C]"
        >
          Mô tả ngắn (tùy chọn)
        </label>
        <input
          id={`${idPrefix}-desc`}
          type="text"
          maxLength={320}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="VD: Ôn nhanh tác giả, hoàn cảnh sáng tác và thể thơ trọng tâm thi vào 10."
          className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE3D3] pt-3">
        <p className="text-xs font-bold text-[#1C1917]">
          Danh sách cặp thẻ ({validCount} cặp hợp lệ — tối thiểu {MIN_PAIR_DECK_ITEMS}, tối đa 30)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowBulkPaste((v) => !v);
              setBulkMessage(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8CCB8] bg-[#FAF5EA] px-2.5 py-1.5 text-xs font-semibold text-[#8F2D22] hover:bg-[#F3E9D6]"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            <span>{showBulkPaste ? "Ẩn ô dán nhanh" : "Dán nhanh nhiều thẻ"}</span>
          </button>
          <button
            type="button"
            onClick={addRow}
            disabled={rows.length >= 30}
            className="inline-flex items-center gap-1 rounded-lg border border-[#244F44]/30 bg-[#EDF5F2] px-2.5 py-1.5 text-xs font-semibold text-[#244F44] hover:bg-[#DCECE6] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Thêm dòng</span>
          </button>
        </div>
      </div>

      {showBulkPaste && (
        <div className="space-y-2 rounded-xl border border-[#B8925A]/50 bg-[#FAF5EA] p-3">
          <p className="text-xs text-[#4A433C]">
            Dán mỗi dòng 1 cặp theo định dạng{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#8F2D22]">
              Mặt trước | Mặt sau | Ghi chú (tùy chọn)
            </code>
          </p>
          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={
              "Truyện Kiều | Nguyễn Du | Thơ lục bát 3.254 câu\nTây Tiến | Quang Dũng | Sáng tác năm 1948 tại Phù Lưu Chanh\nVợ nhặt | Kim Lân | Truyện ngắn về nạn đói 1945"
            }
            className="w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-white p-2.5 text-xs text-[#1C1917] focus:border-[#8F2D22] focus:outline-none"
          />
          {bulkMessage && (
            <p className="text-xs font-medium text-red-700">{bulkMessage}</p>
          )}
          <button
            type="button"
            onClick={applyBulkPaste}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#244F44] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B3D34]"
          >
            Chuyển vào danh sách thẻ
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        {rows.map((row, idx) => (
          <div
            key={row.id}
            className="rounded-xl border border-[#E5DCCB] bg-[#FAF6EE]/70 p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#8F2D22]">
                Thẻ #{idx + 1}
              </span>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  title="Xóa thẻ này"
                  className="rounded-md p-1 text-[#78716C] hover:bg-red-50 hover:text-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={row.front}
                onChange={(e) => updateRow(idx, { front: e.target.value })}
                placeholder="Mặt trước (VD: Truyện Kiều)"
                maxLength={160}
                className="w-full min-w-0 rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-2 text-xs text-[#1C1917] focus:border-[#244F44] focus:outline-none"
              />
              <input
                type="text"
                value={row.back}
                onChange={(e) => updateRow(idx, { back: e.target.value })}
                placeholder="Mặt sau khớp 1-1 (VD: Nguyễn Du)"
                maxLength={240}
                className="w-full min-w-0 rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-2 text-xs text-[#1C1917] focus:border-[#244F44] focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={row.note}
              onChange={(e) => updateRow(idx, { note: e.target.value })}
              placeholder="Ghi chú ôn thi ở mặt sau Flashcard (tùy chọn)"
              maxLength={400}
              className="mt-2 w-full min-w-0 rounded-lg border border-[#E5DCCB] bg-white px-2.5 py-1.5 text-xs text-[#4A433C] focus:border-[#244F44] focus:outline-none"
            />
          </div>
        ))}
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3A332C]">
        <input
          type="checkbox"
          checked={isPublic}
          onChange={(e) => setIsPublic(e.target.checked)}
          className="h-4 w-4 rounded border-[#C8B9A3] accent-[#244F44]"
        />
        <span>Công khai cho học sinh tự ôn Flashcards tại /choi</span>
      </label>
    </div>
  );
}

function DeckCardItem({ deck }: { deck: ManagedGameDeck }) {
  const router = useRouter();
  const { notify } = useAdminToast();
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [pairCount, setPairCount] = useState<number>(
    Math.min(8, Math.max(MIN_PAIR_DECK_ITEMS, deck.items.length))
  );

  // Edit state
  const [title, setTitle] = useState(deck.title);
  const [targetGrade, setTargetGrade] = useState(deck.targetGrade);
  const [description, setDescription] = useState(deck.description);
  const [isPublic, setIsPublic] = useState(deck.isPublic);
  const [rows, setRows] = useState<EditableRow[]>(() =>
    deck.items.length > 0
      ? deck.items.map((item) => ({ ...item }))
      : makeEmptyRows(4)
  );
  const [editError, setEditError] = useState<string | null>(null);

  const availableCounts: number[] = ALLOWED_MATCH_PAIR_COUNTS.filter(
    (c) => c <= deck.items.length
  );
  if (
    deck.items.length >= MIN_PAIR_DECK_ITEMS &&
    !availableCounts.includes(deck.items.length) &&
    deck.items.length < 10
  ) {
    availableCounts.push(deck.items.length);
    availableCounts.sort((a, b) => a - b);
  }
  const effectivePairCount = availableCounts.includes(pairCount)
    ? pairCount
    : availableCounts[availableCounts.length - 1] ??
      Math.min(8, deck.items.length);

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setEditError(null);
    const validItems = rows.filter((r) => r.front.trim() && r.back.trim());
    if (validItems.length < MIN_PAIR_DECK_ITEMS) {
      setEditError(`Cần ít nhất ${MIN_PAIR_DECK_ITEMS} cặp thẻ có đủ Mặt trước & Mặt sau.`);
      return;
    }

    const fd = new FormData();
    fd.set("id", deck.id);
    fd.set("title", title);
    fd.set("targetGrade", targetGrade);
    fd.set("description", description);
    fd.set("isPublic", isPublic ? "true" : "false");
    fd.set("itemsJson", JSON.stringify(validItems));

    startTransition(async () => {
      const res = await updateGameDeck(fd);
      if (res && !res.ok) {
        setEditError(res.error ?? "Không thể lưu bộ thẻ.");
        notify({ type: "error", message: res.error ?? "Không thể lưu bộ thẻ." });
      } else {
        notify({ type: "success", message: res?.message ?? "Đã lưu thay đổi bộ thẻ!" });
        setEditing(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="min-w-0 rounded-2xl border border-[#E5DCCB] bg-[#FFFDF9] p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#244F44]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#244F44]">
              <BookOpen className="h-3 w-3 shrink-0" />
              {deck.items.length} cặp thẻ
            </span>
            {deck.targetGrade && (
              <span className="rounded-full bg-[#FAF5EA] px-2.5 py-0.5 text-[11px] font-bold text-[#8F2D22]">
                Lớp {deck.targetGrade}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                deck.isPublic
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-[#57534E]/15 text-[#4A433C]"
              }`}
            >
              {deck.isPublic ? (
                <>
                  <Globe className="h-3 w-3 shrink-0" /> Flashcards công khai
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3 shrink-0" /> Nội bộ (chỉ mở PIN)
                </>
              )}
            </span>
            {deck.roomCount > 0 && (
              <span className="text-[11px] text-[#57534E]">
                • Đã mở {deck.roomCount} phòng PIN
              </span>
            )}
          </div>

          <h3 className="font-display mt-2 break-words text-lg font-bold text-[#1C1917]">
            {deck.title}
          </h3>
          {deck.description && (
            <p className="mt-1 break-words text-xs text-[#57534E]">
              {deck.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/choi/the-nho/${deck.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D8CCB8] bg-[#FAF6EE] px-2.5 py-1.5 text-xs font-semibold text-[#244F44] hover:bg-[#EDF5F2]"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            <span>Lật thẻ</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setTitle(deck.title);
              setTargetGrade(deck.targetGrade);
              setDescription(deck.description);
              setIsPublic(deck.isPublic);
              setRows(
                deck.items.length > 0
                  ? deck.items.map((item) => ({ ...item }))
                  : makeEmptyRows(4)
              );
              setEditError(null);
              setEditing((v) => !v);
            }}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:border-[#8F2D22] hover:text-[#8F2D22]"
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span>{editing ? "Đóng" : "Sửa thẻ"}</span>
          </button>

          <AdminActionForm
            action={toggleGameDeckPublic}
            successMessage={
              deck.isPublic
                ? "Đã chuyển bộ thẻ sang Nội bộ."
                : "Đã bật công khai Flashcards tại /choi!"
            }
            pendingMessage="Đang cập nhật..."
          >
            <input type="hidden" name="id" value={deck.id} />
            <input
              type="hidden"
              name="isPublic"
              value={deck.isPublic ? "false" : "true"}
            />
            <button
              type="submit"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#FAF6EE]"
            >
              {deck.isPublic ? "Ẩn Flashcards" : "Công khai"}
            </button>
          </AdminActionForm>

          <AdminActionForm
            action={deleteGameDeck}
            successMessage={`Đã xóa bộ thẻ "${deck.title}".`}
            pendingMessage="Đang xóa bộ thẻ..."
          >
            <input type="hidden" name="id" value={deck.id} />
            <ConfirmSubmitButton
              confirmMessage={`Xác nhận xóa bộ thẻ "${deck.title}"? Các phòng Ghép đôi đang gắn với bộ thẻ này cũng sẽ bị xóa.`}
              title="Xóa bộ thẻ"
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </ConfirmSubmitButton>
          </AdminActionForm>
        </div>
      </div>

      {/* Thanh 1-click Mở phòng Ghép đôi Thần tốc */}
      {deck.items.length >= MIN_PAIR_DECK_ITEMS && (
        <AdminActionForm
          action={createDeckGameRoom}
          successMessage="Đã mở phòng Ghép đôi Thần tốc!"
          pendingMessage="Đang mở phòng Ghép đôi & sinh mã PIN..."
          className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#244F44]/20 bg-[#EDF5F2]/70 p-3"
        >
          <input type="hidden" name="deckId" value={deck.id} />
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#244F44]">
              Mở phòng Ghép đôi PIN:
            </span>
            {availableCounts.length > 1 ? (
              <select
                name="pairCount"
                value={effectivePairCount}
                onChange={(e) => setPairCount(Number(e.target.value))}
                className="rounded-lg border border-[#C7D9D3] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917]"
              >
                {availableCounts.map((n) => (
                  <option key={n} value={n}>
                    {n} cặp / ván
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  type="hidden"
                  name="pairCount"
                  value={effectivePairCount}
                />
                <span className="font-semibold text-[#3A332C]">
                  {effectivePairCount} cặp / ván
                </span>
              </>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#244F44] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1B3D34]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Mở phòng Ghép đôi &amp; Sinh PIN</span>
          </button>
        </AdminActionForm>
      )}

      {/* Xem nhanh 3 cặp đầu tiên khi không mở form sửa */}
      {!editing && deck.items.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {deck.items.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="min-w-0 rounded-xl border border-[#EFE7D8] bg-[#FAF6EE]/60 px-3 py-2 text-xs"
            >
              <p className="truncate font-bold text-[#8F2D22]">{item.front}</p>
              <p className="mt-0.5 truncate text-[#244F44]">↔ {item.back}</p>
            </div>
          ))}
          {deck.items.length > 6 && (
            <div className="flex items-center justify-center rounded-xl border border-dashed border-[#D8CCB8] px-3 py-2 text-xs font-medium text-[#57534E]">
              +{deck.items.length - 6} cặp thẻ khác...
            </div>
          )}
        </div>
      )}

      {/* Form chỉnh sửa inline */}
      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="mt-4 space-y-4 border-t border-[#ECE3D3] pt-4"
        >
          <DeckFormFields
            title={title}
            setTitle={setTitle}
            targetGrade={targetGrade}
            setTargetGrade={setTargetGrade}
            description={description}
            setDescription={setDescription}
            isPublic={isPublic}
            setIsPublic={setIsPublic}
            rows={rows}
            setRows={setRows}
            idPrefix={`edit-${deck.id}`}
          />

          {editError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {editError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-xl border border-[#D8CCB8] bg-white px-4 py-2 text-xs font-semibold text-[#4A433C]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#244F44] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B3D34] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isPending ? "Đang lưu..." : "Lưu thay đổi bộ thẻ"}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function PoemDeckCardItem({ deck }: { deck: ManagedGameDeck }) {
  const poemItems = deck.poemItems ?? [];
  const [secondsPerQuestion, setSecondsPerQuestion] = useState<number>(30);

  return (
    <div className="min-w-0 rounded-2xl border border-[#244F44]/25 bg-[#FFFDF9] p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#244F44]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#244F44]">
              <Feather className="h-3 w-3 shrink-0" />
              Điền thơ / Nối vế ({poemItems.length} câu)
            </span>
            {deck.targetGrade && (
              <span className="rounded-full bg-[#FAF5EA] px-2.5 py-0.5 text-[11px] font-bold text-[#8F2D22]">
                Lớp {deck.targetGrade}
              </span>
            )}
            {deck.roomCount > 0 && (
              <span className="text-[11px] text-[#57534E]">
                • Đã mở {deck.roomCount} phòng PIN
              </span>
            )}
          </div>

          <h3 className="font-display mt-2 break-words text-lg font-bold text-[#1C1917]">
            {deck.title}
          </h3>
          {deck.description && (
            <p className="mt-1 break-words text-xs text-[#57534E]">
              {deck.description}
            </p>
          )}
        </div>

        <AdminActionForm
          action={deleteGameDeck}
          successMessage={`Đã xóa bộ Điền thơ "${deck.title}".`}
          pendingMessage="Đang xóa..."
        >
          <input type="hidden" name="id" value={deck.id} />
          <ConfirmSubmitButton
            confirmMessage={`Xác nhận xóa bộ Điền thơ "${deck.title}"? Các phòng Điền thơ đang gắn với bộ này cũng sẽ bị xóa.`}
            title="Xóa bộ Điền thơ"
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </ConfirmSubmitButton>
        </AdminActionForm>
      </div>

      {poemItems.length >= MIN_POEM_FILL_ITEMS && (
        <AdminActionForm
          action={createDeckGameRoom}
          successMessage="Đã mở phòng Điền thơ / Nối vế!"
          pendingMessage="Đang mở phòng Điền thơ & sinh mã PIN..."
          className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#244F44]/20 bg-[#EDF5F2]/70 p-3"
        >
          <input type="hidden" name="deckId" value={deck.id} />
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#244F44]">
              Mở phòng Điền thơ PIN:
            </span>
            <select
              name="secondsPerQuestion"
              value={secondsPerQuestion}
              onChange={(e) => setSecondsPerQuestion(Number(e.target.value))}
              className="rounded-lg border border-[#C7D9D3] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917]"
            >
              {ALLOWED_POEM_FILL_SECONDS.map((s) => (
                <option key={s} value={s}>
                  {s} giây / câu
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#244F44] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1B3D34]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Mở phòng Điền thơ &amp; Sinh PIN</span>
          </button>
        </AdminActionForm>
      )}

      {poemItems.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {poemItems.slice(0, 4).map((item) => (
            <div
              key={item.id}
              className="min-w-0 rounded-xl border border-[#EFE7D8] bg-[#FAF6EE]/60 px-3 py-2 text-xs"
            >
              <p className="truncate font-semibold text-[#57534E]">
                {item.prompt}
              </p>
              <p className="mt-0.5 line-clamp-2 whitespace-pre-line font-medium text-[#1C1917]">
                {item.template}
              </p>
              <p className="mt-1 truncate text-[11px] font-bold text-[#244F44]">
                Đáp án: {item.answers.join(" • ")}
              </p>
            </div>
          ))}
          {poemItems.length > 4 && (
            <div className="flex items-center justify-center rounded-xl border border-dashed border-[#D8CCB8] px-3 py-2 text-xs font-medium text-[#57534E]">
              +{poemItems.length - 4} câu thơ khác...
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface EditablePoemRow {
  id: string;
  prompt: string;
  template: string;
  answersCsv: string;
  distractorsCsv: string;
  explanation: string;
}

function makeEmptyPoemRows(count = 3): EditablePoemRow[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `poem_${idx + 1}_${Date.now()}`,
    prompt: "Điền từ còn thiếu vào câu thơ sau:",
    template: "",
    answersCsv: "",
    distractorsCsv: "",
    explanation: "",
  }));
}

export function GameDeckManager({ decks }: { decks: ManagedGameDeck[] }) {
  const router = useRouter();
  const { notify } = useAdminToast();
  const [poemTitle, setPoemTitle] = useState("");
  const [poemGrade, setPoemGrade] = useState("");
  const [poemDesc, setPoemDesc] = useState("");
  const [poemRows, setPoemRows] = useState<EditablePoemRow[]>(() =>
    makeEmptyPoemRows(3)
  );
  const [poemError, setPoemError] = useState<string | null>(null);
  const [isPoemPending, startPoemTransition] = useTransition();

  function handleCreatePoemDeck(e: React.FormEvent) {
    e.preventDefault();
    setPoemError(null);
    const items = poemRows
      .map((r, idx) => ({
        id: `p${idx + 1}`,
        prompt: r.prompt.trim(),
        template: r.template.trim(),
        answers: r.answersCsv
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        distractors: r.distractorsCsv
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        explanation: r.explanation.trim(),
      }))
      .filter(
        (r) =>
          r.prompt &&
          countTemplateBlanks(r.template) > 0 &&
          countTemplateBlanks(r.template) === r.answers.length &&
          r.distractors.length > 0
      );

    if (items.length < MIN_POEM_FILL_ITEMS) {
      setPoemError(
        `Cần ít nhất ${MIN_POEM_FILL_ITEMS} câu thơ hợp lệ (mỗi câu có dấu ___ khớp số đáp án và ít nhất 1 từ gây nhiễu).`
      );
      return;
    }

    const fd = new FormData();
    fd.set("title", poemTitle);
    fd.set("targetGrade", poemGrade);
    fd.set("description", poemDesc);
    fd.set("itemsJson", JSON.stringify(items));

    startPoemTransition(async () => {
      const res = await createPoemFillDeck(fd);
      if (res && !res.ok) {
        setPoemError(res.error ?? "Không thể lưu bộ Điền thơ.");
        notify({ type: "error", message: res.error ?? "Không thể lưu bộ Điền thơ." });
      } else {
        notify({ type: "success", message: res?.message ?? "Đã lưu bộ Điền thơ!" });
        setPoemTitle("");
        setPoemGrade("");
        setPoemDesc("");
        setPoemRows(makeEmptyPoemRows(3));
        router.refresh();
      }
    });
  }
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState("");
  const [targetGrade, setTargetGrade] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [rows, setRows] = useState<EditableRow[]>(() => makeEmptyRows(4));
  const [createError, setCreateError] = useState<string | null>(null);

  function handleCreateDeck(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    const validItems = rows.filter((r) => r.front.trim() && r.back.trim());
    if (validItems.length < MIN_PAIR_DECK_ITEMS) {
      setCreateError(
        `Vui lòng nhập ít nhất ${MIN_PAIR_DECK_ITEMS} cặp thẻ hợp lệ (có đủ Mặt trước và Mặt sau).`
      );
      return;
    }

    const fd = new FormData();
    fd.set("title", title);
    fd.set("targetGrade", targetGrade);
    fd.set("description", description);
    fd.set("isPublic", isPublic ? "true" : "false");
    fd.set("itemsJson", JSON.stringify(validItems));

    startTransition(async () => {
      const res = await createGameDeck(fd);
      if (res && !res.ok) {
        setCreateError(res.error ?? "Không thể tạo bộ thẻ.");
        notify({ type: "error", message: res.error ?? "Không thể tạo bộ thẻ." });
      } else {
        notify({ type: "success", message: res?.message ?? "Đã tạo bộ thẻ mới!" });
        setTitle("");
        setTargetGrade("");
        setDescription("");
        setIsPublic(true);
        setRows(makeEmptyRows(4));
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Form soạn thủ công / dán nhanh */}
      <details className="editorial-card group min-w-0 rounded-2xl p-5 sm:p-6">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#244F44] text-white shadow-xs">
              <Plus className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                Tự soạn Bộ Thẻ thủ công hoặc Dán nhanh từ Word
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Nhấn để mở trình soạn từng cặp thẻ hoặc dán nhanh nhiều dòng dạng{" "}
                <code>Mặt trước | Mặt sau | Ghi chú</code>.
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-[#244F44]/25 bg-[#EDF5F2] px-3 py-1 text-xs font-bold text-[#244F44]">
            Mở trình soạn tay
          </span>
        </summary>

        <form onSubmit={handleCreateDeck} className="mt-5 space-y-4 border-t border-[#ECE3D3] pt-4">
          <DeckFormFields
            title={title}
            setTitle={setTitle}
            targetGrade={targetGrade}
            setTargetGrade={setTargetGrade}
            description={description}
            setDescription={setDescription}
            isPublic={isPublic}
            setIsPublic={setIsPublic}
            rows={rows}
            setRows={setRows}
            idPrefix="create-deck"
          />

          {createError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {createError}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#244F44] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1B3D34] disabled:opacity-60 sm:w-auto"
          >
            <Save className="h-4 w-4" />
            <span>{isPending ? "Đang lưu bộ thẻ..." : "Lưu Bộ Thẻ vào Kho"}</span>
          </button>
        </form>
      </details>

      {/* Form soạn thủ công Bộ Điền thơ / Nối vế */}
      <details className="editorial-card group min-w-0 rounded-2xl p-5 sm:p-6">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9A6B2F] text-white shadow-xs">
              <Feather className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                Tự soạn Bộ câu Điền thơ / Nối vế thủ công
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Dùng dấu <code>___</code> cho vị trí khuyết từ trong câu thơ/câu văn, điền đáp án và từ gây nhiễu ngăn cách bằng dấu phẩy.
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-[#9A6B2F]/35 bg-[#FAF5EA] px-3 py-1 text-xs font-bold text-[#7A5221]">
            Soạn câu Điền thơ
          </span>
        </summary>

        <form onSubmit={handleCreatePoemDeck} className="mt-5 space-y-4 border-t border-[#ECE3D3] pt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="min-w-0 sm:col-span-2">
              <label className="block text-xs font-semibold text-[#3A332C]">
                Tên bộ câu Điền thơ *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={poemTitle}
                onChange={(e) => setPoemTitle(e.target.value)}
                placeholder="VD: Ôn thuộc thơ Tây Tiến – Quang Dũng"
                className="mt-1 w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[#3A332C]">
                Khối lớp
              </label>
              <select
                value={poemGrade}
                onChange={(e) => setPoemGrade(e.target.value)}
                className="mt-1 w-full min-w-0 max-w-full rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
              >
                <option value="">Chung</option>
                {["6", "7", "8", "9", "10", "11", "12"].map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            maxLength={320}
            value={poemDesc}
            onChange={(e) => setPoemDesc(e.target.value)}
            placeholder="Mô tả ngắn (tùy chọn)"
            className="w-full min-w-0 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1C1917] focus:border-[#244F44] focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#1C1917]">
              Danh sách câu thơ (tối thiểu {MIN_POEM_FILL_ITEMS} câu)
            </p>
            <button
              type="button"
              disabled={poemRows.length >= 20}
              onClick={() =>
                setPoemRows((prev) => [
                  ...prev,
                  {
                    id: `poem_${prev.length + 1}_${Date.now()}`,
                    prompt: "Điền từ còn thiếu vào câu thơ sau:",
                    template: "",
                    answersCsv: "",
                    distractorsCsv: "",
                    explanation: "",
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#244F44]/30 bg-[#EDF5F2] px-2.5 py-1.5 text-xs font-semibold text-[#244F44]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm câu thơ</span>
            </button>
          </div>

          <div className="space-y-3">
            {poemRows.map((row, idx) => (
              <div
                key={row.id}
                className="space-y-2 rounded-xl border border-[#E5DCCB] bg-[#FAF6EE]/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-[#244F44]">
                    Câu thơ #{idx + 1}
                  </span>
                  {poemRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPoemRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-md p-1 text-[#78716C] hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={row.prompt}
                  onChange={(e) =>
                    setPoemRows((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, prompt: e.target.value } : r
                      )
                    )
                  }
                  placeholder="Yêu cầu (VD: Hoàn thiện câu thơ mở đầu bài Tây Tiến)"
                  className="w-full rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  value={row.template}
                  onChange={(e) =>
                    setPoemRows((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, template: e.target.value } : r
                      )
                    )
                  }
                  placeholder="Câu thơ có dấu ___ (VD: Sông Mã xa rồi ___ ơi! / Nhớ về rừng núi nhớ ___)"
                  className="w-full rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={row.answersCsv}
                    onChange={(e) =>
                      setPoemRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, answersCsv: e.target.value } : r
                        )
                      )
                    }
                    placeholder="Đáp án đúng theo thứ tự, cách nhau dấu phẩy (VD: Tây Tiến, chơi vơi)"
                    className="w-full rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.distractorsCsv}
                    onChange={(e) =>
                      setPoemRows((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? { ...r, distractorsCsv: e.target.value }
                            : r
                        )
                      )
                    }
                    placeholder="Từ gây nhiễu, cách nhau dấu phẩy (VD: Việt Bắc, xa xôi, mù khơi)"
                    className="w-full rounded-lg border border-[#D8CCB8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={row.explanation}
                  onChange={(e) =>
                    setPoemRows((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, explanation: e.target.value } : r
                      )
                    )
                  }
                  placeholder="Ghi chú ý nghĩa / cảm thụ sau khi nộp (tùy chọn)"
                  className="w-full rounded-lg border border-[#E5DCCB] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          {poemError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {poemError}
            </p>
          )}

          <button
            type="submit"
            disabled={isPoemPending}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#9A6B2F] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#7A5221] disabled:opacity-60 sm:w-auto"
          >
            <Save className="h-4 w-4" />
            <span>
              {isPoemPending ? "Đang lưu bộ Điền thơ..." : "Lưu Bộ Điền thơ vào Kho"}
            </span>
          </button>
        </form>
      </details>

      {/* Danh sách Kho Bộ Thẻ hiện có */}
      <div className="editorial-card min-w-0 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 shrink-0 text-[#244F44]" />
            <h2 className="font-display text-lg font-bold text-[#1C1917]">
              Kho Bộ Thẻ hiện có ({decks.length})
            </h2>
          </div>
          <Link
            href="/choi"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#8F2D22] hover:underline"
          >
            <span>Xem trang Flashcards công khai (/choi)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {decks.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-6 text-center">
            <p className="text-sm font-semibold text-[#1C1917]">
              Chưa có bộ thẻ nào trong kho.
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              Cô có thể dùng khung <strong>AI tạo nhanh Bộ Thẻ</strong> ở trên (10 giây có ngay 10 cặp thẻ) hoặc mở trình soạn tay để nhập theo ý muốn.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {decks.map((deck) =>
              deck.deckType === "POEM_FILL" ? (
                <PoemDeckCardItem key={deck.id} deck={deck} />
              ) : (
                <DeckCardItem key={deck.id} deck={deck} />
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
