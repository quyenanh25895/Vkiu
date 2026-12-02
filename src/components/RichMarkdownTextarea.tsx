"use client";

import { useRef, useState } from "react";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  AlignLeft,
  Bold,
  Eye,
  Heading3,
  Italic,
  List,
  PenLine,
  Quote,
} from "lucide-react";

interface RichMarkdownTextareaProps {
  value: string;
  onChange: (val: string) => void;
  rows?: number;
  placeholder?: string;
  label?: string;
}

export function RichMarkdownTextarea({
  value,
  onChange,
  rows = 4,
  placeholder,
  label,
}: RichMarkdownTextareaProps) {
  const [preview, setPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  function wrapSelection(prefix: string, suffix = prefix, fallback = "văn bản") {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + prefix + selected + suffix + value.slice(end);
    onChange(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  }

  function prefixSelectedLines(prefix: string) {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    const target = selected || value;
    const formatted = target
      .split("\n")
      .map((line) => (line.trim() ? `${prefix}${line}` : line))
      .join("\n");

    if (selected) {
      onChange(value.slice(0, start) + formatted + value.slice(end));
    } else {
      onChange(formatted);
    }
  }

  function formatPoemLines() {
    // Ngắt dòng chuẩn cho thơ trong Markdown (thêm 2 dấu cách cuối mỗi dòng + trích dẫn đẹp)
    const formatted = value
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return "";
        const clean = trimmed.replace(/^>\s*/, "");
        return `> ${clean}  `;
      })
      .join("\n");
    onChange(formatted);
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {label && (
          <span className="text-xs font-semibold text-[#4A433C]">{label}</span>
        )}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E4DBCE] bg-[#FAF7F2] p-1">
          <button
            type="button"
            title="In đậm"
            onClick={() => wrapSelection("**", "**", "chữ đậm")}
            className="rounded p-1.5 text-[#3A332C] hover:bg-white hover:text-[#9B3B2E]"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="In nghiêng"
            onClick={() => wrapSelection("*", "*", "chữ nghiêng")}
            className="rounded p-1.5 text-[#3A332C] hover:bg-white hover:text-[#9B3B2E]"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Tiêu đề nhỏ"
            onClick={() => prefixSelectedLines("### ")}
            className="rounded p-1.5 text-[#3A332C] hover:bg-white hover:text-[#9B3B2E]"
          >
            <Heading3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Khung trích dẫn"
            onClick={() => prefixSelectedLines("> ")}
            className="rounded p-1.5 text-[#3A332C] hover:bg-white hover:text-[#9B3B2E]"
          >
            <Quote className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Danh sách gạch đầu dòng"
            onClick={() => prefixSelectedLines("- ")}
            className="rounded p-1.5 text-[#3A332C] hover:bg-white hover:text-[#9B3B2E]"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Căn chỉnh ngắt dòng thơ đẹp"
            onClick={formatPoemLines}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-[#9B3B2E] hover:bg-white"
          >
            <AlignLeft className="h-3 w-3" /> Căn thơ
          </button>

          <span className="mx-1 h-4 w-px bg-[#D8CEC0]" />

          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
              preview
                ? "bg-[#2F5D50] text-white"
                : "text-[#3A332C] hover:bg-white"
            }`}
          >
            {preview ? (
              <>
                <PenLine className="h-3 w-3" /> Soạn tiếp
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" /> Xem trước
              </>
            )}
          </button>
        </div>
      </div>

      {preview ? (
        <div className="min-h-24 rounded-xl border border-[#D8CEC0] bg-white p-4 text-sm">
          {value.trim() ? (
            <MarkdownRenderer content={value} />
          ) : (
            <p className="text-xs italic text-[#8C837A]">(Chưa có nội dung để xem trước)</p>
          )}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-[#D8CEC0] bg-white p-3 text-sm leading-relaxed text-[#1F2421] focus:border-[#9B3B2E] focus:outline-none"
        />
      )}
    </div>
  );
}
