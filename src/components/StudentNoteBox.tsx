"use client";

import { useState } from "react";
import { Check, Save } from "lucide-react";

interface StudentNoteBoxProps {
  lessonId: string;
  initialContent: string;
}

export function StudentNoteBox({ lessonId, initialContent }: StudentNoteBoxProps) {
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId, content }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-literary text-base font-bold text-[#1F2421]">
          Ghi chú cá nhân của bạn
        </h2>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#2F5D50] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#244A3F] disabled:opacity-60"
        >
          {saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
          {saving ? "Đang lưu..." : saved ? "Đã lưu" : "Lưu ghi chú"}
        </button>
      </div>
      <textarea
        rows={5}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Ghi lại ý chính, câu thơ hay, dẫn chứng hoặc câu hỏi cần hỏi cô trên lớp..."
        className="mt-3 w-full min-w-0 rounded-xl border border-[#D8CEC0] bg-[#FAF7F2] p-3 text-base text-[#1F2421] focus:border-[#2F5D50] focus:bg-white focus:outline-none sm:text-sm"
      />
    </div>
  );
}
