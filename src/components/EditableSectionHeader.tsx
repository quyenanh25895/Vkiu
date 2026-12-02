"use client";

import { useState, useTransition } from "react";
import { updateSectionGroup } from "@/app/quan-tri/actions";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { RichMarkdownTextarea } from "@/components/RichMarkdownTextarea";
import { BookOpenText, Check, Pencil, Save, X } from "lucide-react";

interface EditableSectionHeaderProps {
  quizId: string;
  questionIds: string[];
  initialTitle: string;
  initialPassage: string;
}

export function EditableSectionHeader({
  quizId,
  questionIds,
  initialTitle,
  initialPassage,
}: EditableSectionHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [passage, setPassage] = useState(initialPassage);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    startTransition(async () => {
      const res = await updateSectionGroup({
        quizId,
        questionIds,
        sectionTitle: title,
        sectionPassage: passage,
      });
      if (res.ok) {
        setEditing(false);
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2000);
      }
    });
  }

  if (editing) {
    return (
      <div className="rounded-2xl border-2 border-[#9B3B2E]/35 bg-[#FFFDF9] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase text-[#9B3B2E]">
            Chỉnh sửa & Format đề bài / ngữ liệu phần này
          </span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#6B635B] hover:bg-[#F3ECE1]"
          >
            <X className="h-3.5 w-3.5" /> Hủy
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tiêu đề phần (VD: Đề 7. Đọc bài thơ và trả lời câu hỏi)"
          className="w-full rounded-xl border border-[#D8CEC0] bg-white px-3 py-2 text-sm font-bold text-[#1F2421]"
        />

        <RichMarkdownTextarea
          label="Ngữ liệu đọc hiểu / Đề bài (hỗ trợ căn thơ, in đậm, trích dẫn)"
          value={passage}
          onChange={setPassage}
          rows={6}
          placeholder="Nhập hoặc căn chỉnh bài thơ / đoạn trích..."
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-xl border border-[#D8CEC0] bg-white px-3.5 py-2 text-xs font-semibold text-[#544C44]"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B3B2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7F2E23] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {isPending ? "Đang lưu..." : "Lưu định dạng đề bài"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#EFE8DD] bg-[#FAF3E9] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        {title ? (
          <h3 className="font-literary flex items-center gap-2 text-base font-bold text-[#9B3B2E]">
            <BookOpenText className="h-4 w-4 shrink-0" />
            {title}
          </h3>
        ) : (
          <span className="text-xs font-semibold text-[#6B635B]">Ngữ liệu phần này</span>
        )}

        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-1 text-xs font-semibold text-[#3A332C] hover:border-[#9B3B2E] hover:text-[#9B3B2E]"
        >
          {savedNotice ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#2F5D50]" /> Đã lưu
            </>
          ) : (
            <>
              <Pencil className="h-3.5 w-3.5" /> Sửa & Format đề bài
            </>
          )}
        </button>
      </div>
      {passage && <MarkdownRenderer content={passage} className="mt-2 text-sm" />}
    </div>
  );
}
