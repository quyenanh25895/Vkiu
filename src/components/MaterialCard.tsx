"use client";

import { useState } from "react";
import {
  getDriveDownloadUrl,
  getDrivePreviewUrl,
  getDriveViewUrl,
} from "@/lib/gdrive";
import { MATERIAL_CATEGORY_LABELS } from "@/lib/utils";
import { Download, ExternalLink, Eye, EyeOff, FileText } from "lucide-react";

interface MaterialCardProps {
  title: string;
  category: string;
  description?: string | null;
  driveUrl: string;
  driveFileId?: string | null;
  lessonTitle?: string | null;
  compact?: boolean;
}

export function MaterialCard({
  title,
  category,
  description,
  driveUrl,
  driveFileId,
  lessonTitle,
  compact = false,
}: MaterialCardProps) {
  const [showPreview, setShowPreview] = useState(false);

  const viewUrl = driveFileId ? getDriveViewUrl(driveFileId) : driveUrl;
  const downloadUrl = driveFileId ? getDriveDownloadUrl(driveFileId) : null;
  const previewUrl = driveFileId ? getDrivePreviewUrl(driveFileId) : null;

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border border-[#E8E1D5] bg-white shadow-xs ${
        compact ? "p-3.5" : "p-5"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-md bg-[#F3ECE1] px-2.5 py-0.5 text-[11px] font-semibold text-[#9B3B2E]">
            {MATERIAL_CATEGORY_LABELS[category] ?? category}
          </span>
          <FileText className="h-4 w-4 text-[#8C837A]" />
        </div>

        <h3
          className={`font-literary mt-2 font-bold text-[#1F2421] ${
            compact ? "text-sm" : "text-lg"
          }`}
        >
          {title}
        </h3>

        {description && (
          <p className={`mt-1.5 leading-relaxed text-[#544C44] ${compact ? "text-xs" : "text-sm"}`}>
            {description}
          </p>
        )}

        {lessonTitle && (
          <p className="mt-1.5 text-xs text-[#6B635B]">Thuộc bài: {lessonTitle}</p>
        )}
      </div>

      {showPreview && previewUrl && (
        <div className="mt-3 overflow-hidden rounded-xl border border-[#D8CEC0] bg-[#FAF7F2]">
          <iframe
            src={previewUrl}
            title={`Xem trước: ${title}`}
            className="h-80 w-full"
            allow="autoplay"
          />
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {previewUrl && (
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C8B8] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#2C2824] hover:bg-[#F3ECE1] transition-colors"
          >
            {showPreview ? (
              <>
                <EyeOff className="h-3.5 w-3.5" /> Ẩn xem trước
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" /> Xem trước
              </>
            )}
          </button>
        )}

        {downloadUrl && (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F5D50] px-3 py-2 text-xs font-semibold text-white hover:bg-[#244A3F] transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Tải trực tiếp
          </a>
        )}

        <a
          href={viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
            downloadUrl
              ? "border border-[#2F5D50]/30 text-[#2F5D50] hover:bg-[#EDF5F2]"
              : "bg-[#2F5D50] text-white hover:bg-[#244A3F]"
          }`}
        >
          <span>Mở Google Drive</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}
