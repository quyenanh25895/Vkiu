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
      className={`editorial-card editorial-card-hover flex min-w-0 flex-col justify-between rounded-2xl ${
        compact ? "p-4" : "p-5 sm:p-6"
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-md border border-[#E5DCCB] bg-[#F7F1E5] px-2.5 py-0.5 text-[11px] font-semibold text-[#8F2D22]">
            {MATERIAL_CATEGORY_LABELS[category] ?? category}
          </span>
          <FileText className="h-4 w-4 shrink-0 text-[#B8925A]" aria-hidden="true" />
        </div>

        <h3
          className={`font-display mt-2.5 break-words font-bold leading-snug text-[#1C1917] ${
            compact ? "text-base" : "text-lg sm:text-xl"
          }`}
        >
          {title}
        </h3>

        {description && (
          <p className={`mt-1.5 break-words leading-relaxed text-[#57534E] ${compact ? "text-xs" : "text-sm"}`}>
            {description}
          </p>
        )}

        {lessonTitle && (
          <p className="mt-2 text-xs italic text-[#6B635B]">Thuộc bài: {lessonTitle}</p>
        )}
      </div>

      {showPreview && previewUrl && (
        <div className="mt-3.5 overflow-hidden rounded-xl border border-[#D3C5AE] bg-[#F7F1E5]">
          <iframe
            src={previewUrl}
            title={`Xem trước: ${title}`}
            className="h-64 w-full sm:h-80"
            allow="autoplay"
          />
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EFE7D8] pt-4">
        {previewUrl && (
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D3C5AE] bg-[#F7F1E5] px-3 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:border-[#B8925A] hover:bg-[#EFE6D5]"
          >
            {showPreview ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Ẩn xem trước
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Xem trước
              </>
            )}
          </button>
        )}

        {downloadUrl && (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#244F44] px-3 py-2 text-xs font-semibold text-[#FFFDF9] transition-colors hover:bg-[#1B3D34]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Tải trực tiếp
          </a>
        )}

        <a
          href={viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
            downloadUrl
              ? "border border-[#244F44]/30 text-[#244F44] hover:bg-[#EAF2EF]"
              : "bg-[#244F44] text-[#FFFDF9] hover:bg-[#1B3D34]"
          }`}
        >
          <span>Mở Google Drive</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}
