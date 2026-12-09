"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const STRUCTURAL_MD_LINE_REGEX =
  /^\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s?|```|~~~|\||(?:[-*_]\s*){3,}$)/;

/**
 * Giữ nguyên xuống dòng đơn (\n) cho các câu thơ và đoạn văn Ngữ văn
 * mà không làm hỏng bảng (GFM table), danh sách, trích dẫn hay khối code Markdown.
 */
function preservePoetryLineBreaks(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  let inCodeFence = false;
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^(?:```|~~~)/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      out.push(line);
      continue;
    }

    if (inCodeFence || i === lines.length - 1) {
      out.push(line);
      continue;
    }

    const nextLine = lines[i + 1];
    const nextTrimmed = nextLine.trim();

    if (
      trimmed.length > 0 &&
      nextTrimmed.length > 0 &&
      !STRUCTURAL_MD_LINE_REGEX.test(line) &&
      !STRUCTURAL_MD_LINE_REGEX.test(nextLine) &&
      !line.endsWith("  ") &&
      !line.endsWith("\\")
    ) {
      out.push(`${line}  `);
    } else {
      out.push(line);
    }
  }

  return out.join("\n");
}

export function MarkdownRenderer({ content, className = "" }: MarkdownRendererProps) {
  const prepared = preservePoetryLineBreaks(content);
  return (
    <div className={`prose-literary text-[#2C2824] ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{prepared}</ReactMarkdown>
    </div>
  );
}
