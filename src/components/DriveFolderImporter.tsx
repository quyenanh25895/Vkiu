"use client";

import { useState, useTransition } from "react";
import {
  bulkImportDriveMaterials,
  saveDriveFolderSettings,
} from "@/app/quan-tri/actions";
import {
  ClassTargetSelector,
  type ClassGroupOption,
} from "@/components/ClassTargetSelector";
import {
  AlertCircle,
  CheckCircle2,
  FolderSearch,
  Globe,
  Lock,
  Save,
  UploadCloud,
} from "lucide-react";

interface ScannedFileRow {
  fileId: string;
  name: string;
  driveUrl: string;
  alreadyImported: boolean;
  selected: boolean;
  isPublic: boolean;
  category: "LESSON_PLAN" | "WORKSHEET" | "ANSWER_KEY" | "MOCK_EXAM";
  lessonId: string;
}

interface LessonOption {
  id: string;
  label: string;
}

interface DriveFolderImporterProps {
  lessons: LessonOption[];
  classGroups?: ClassGroupOption[];
  initialPublicFolderUrl: string;
  initialInternalFolderUrl: string;
}

export function DriveFolderImporter({
  lessons,
  classGroups = [],
  initialPublicFolderUrl,
  initialInternalFolderUrl,
}: DriveFolderImporterProps) {
  const [publicFolderUrl, setPublicFolderUrl] = useState(initialPublicFolderUrl);
  const [internalFolderUrl, setInternalFolderUrl] = useState(initialInternalFolderUrl);
  const [targetGrade, setTargetGrade] = useState("");
  const [targetClassGroupId, setTargetClassGroupId] = useState("");
  const [savingFolders, startSaveFolders] = useTransition();

  const [scanningMode, setScanningMode] = useState<"public" | "internal" | null>(null);
  const [files, setFiles] = useState<ScannedFileRow[]>([]);
  const [message, setMessage] = useState<{ type: "ok" | "err" | "warn"; text: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  function handleSavePinnedFolders() {
    setMessage(null);
    startSaveFolders(async () => {
      const res = await saveDriveFolderSettings(publicFolderUrl, internalFolderUrl);
      if (res.error) {
        setMessage({ type: "err", text: res.error });
      } else {
        setMessage({
          type: "ok",
          text: "Đã lưu cố định link 2 thư mục Google Drive! Lần sau bạn chỉ cần bấm Quét 1 chạm.",
        });
      }
    });
  }

  async function scanFolder(targetUrl: string, defaultPublic: boolean) {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setMessage({
        type: "warn",
        text: defaultPublic
          ? "Bạn chưa nhập link thư mục Công khai."
          : "Bạn chưa nhập link thư mục Nội bộ.",
      });
      return;
    }

    setScanningMode(defaultPublic ? "public" : "internal");
    setMessage(null);

    try {
      const res = await fetch("/api/admin/drive-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderUrl: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Không thể quét thư mục." });
        setFiles([]);
      } else if (data.warning) {
        setMessage({ type: "warn", text: data.warning });
        setFiles([]);
      } else {
        const rows: ScannedFileRow[] = (data.files ?? []).map(
          (f: {
            fileId: string;
            name: string;
            driveUrl: string;
            alreadyImported: boolean;
          }) => ({
            ...f,
            selected: !f.alreadyImported,
            isPublic: defaultPublic,
            category: defaultPublic ? "MOCK_EXAM" : "WORKSHEET",
            lessonId: "",
          })
        );
        setFiles(rows);
        setMessage({
          type: "ok",
          text: `Đã quét thấy ${rows.length} file từ thư mục ${
            defaultPublic ? "Công khai (Khách)" : "Nội bộ (Lớp học)"
          }.`,
        });
      }
    } catch {
      setMessage({ type: "err", text: "Lỗi kết nối mạng khi quét thư mục." });
    } finally {
      setScanningMode(null);
    }
  }

  function updateRow(fileId: string, patch: Partial<ScannedFileRow>) {
    setFiles((prev) =>
      prev.map((row) => (row.fileId === fileId ? { ...row, ...patch } : row))
    );
  }

  function setAllPublic(val: boolean) {
    setFiles((prev) =>
      prev.map((row) => (row.alreadyImported ? row : { ...row, isPublic: val }))
    );
  }

  function handleImport() {
    const chosen = files.filter((f) => f.selected && !f.alreadyImported);
    if (chosen.length === 0) return;
    setMessage(null);

    startTransition(async () => {
      const res = await bulkImportDriveMaterials(
        chosen.map((c) => ({
          fileId: c.fileId,
          title: c.name,
          driveUrl: c.driveUrl,
          category: c.category,
          lessonId: c.lessonId || null,
          isPublic: c.isPublic,
          targetGrade,
          classGroupId: targetClassGroupId || null,
        }))
      );
      if (res.error) {
        setMessage({ type: "err", text: res.error });
      } else {
        setMessage({
          type: "ok",
          text: `Đã nhập thành công ${res.insertedCount} tài liệu từ Google Drive!`,
        });
        setFiles((prev) =>
          prev.map((r) =>
            chosen.some((c) => c.fileId === r.fileId)
              ? { ...r, alreadyImported: true, selected: false }
              : r
          )
        );
      }
    });
  }

  const selectedCount = files.filter((f) => f.selected && !f.alreadyImported).length;

  return (
    <section className="rounded-2xl border border-[#E8E1D5] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-literary flex items-center gap-2 text-lg font-bold text-[#1F2421]">
            <FolderSearch className="h-5 w-5 shrink-0 text-[#2F5D50]" />
            2 Thư mục Google Drive cố định & Quét file 1 chạm
          </h2>
          <p className="mt-1 text-xs text-[#6B635B]">
            Dán và lưu cố định 2 link thư mục riêng của bạn (1 lần duy nhất). Sau này chỉ cần bấm <strong>Quét</strong> để đồng bộ file mới.
          </p>
        </div>

        <button
          type="button"
          disabled={savingFolders}
          onClick={handleSavePinnedFolders}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F2421] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A332C] disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {savingFolders ? "Đang lưu..." : "Lưu cố định 2 link"}
        </button>
      </div>

      {/* 2 ô cấu hình thư mục cố định */}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5">
          <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            Thư mục 1: Tài liệu Công khai (dành cho Khách)
          </label>
          <div className="mt-2 flex gap-2">
            <input
              type="url"
              value={publicFolderUrl}
              onChange={(e) => setPublicFolderUrl(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="min-w-0 flex-1 rounded-lg border border-[#D8CEC0] bg-white px-3 py-2 text-xs focus:border-amber-600 focus:outline-none"
            />
            <button
              type="button"
              disabled={scanningMode !== null}
              onClick={() => void scanFolder(publicFolderUrl, true)}
              className="shrink-0 rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {scanningMode === "public" ? "Đang quét..." : "Quét"}
            </button>
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#2F5D50]/25 bg-[#EDF5F2]/60 p-3.5">
          <label className="flex items-center gap-1.5 text-xs font-bold text-[#2F5D50]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            Thư mục 2: Tài liệu Nội bộ (dành cho Học sinh lớp học)
          </label>
          <div className="mt-2 flex gap-2">
            <input
              type="url"
              value={internalFolderUrl}
              onChange={(e) => setInternalFolderUrl(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="min-w-0 flex-1 rounded-lg border border-[#D8CEC0] bg-white px-3 py-2 text-xs focus:border-[#2F5D50] focus:outline-none"
            />
            <button
              type="button"
              disabled={scanningMode !== null}
              onClick={() => void scanFolder(internalFolderUrl, false)}
              className="shrink-0 rounded-lg bg-[#2F5D50] px-3 py-2 text-xs font-semibold text-white hover:bg-[#244A3F] disabled:opacity-60"
            >
              {scanningMode === "internal" ? "Đang quét..." : "Quét"}
            </button>
          </div>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
            message.type === "ok"
              ? "border border-[#2F5D50]/30 bg-[#EDF5F2] text-[#2F5D50]"
              : message.type === "warn"
              ? "border border-amber-200 bg-amber-50 text-amber-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {files.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAllPublic(true)}
                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
              >
                Đặt tất cả: Công khai (Khách)
              </button>
              <button
                type="button"
                onClick={() => setAllPublic(false)}
                className="rounded-lg border border-[#D8CEC0] bg-[#FAF7F2] px-2.5 py-1 font-semibold text-[#3A332C] hover:bg-[#F3ECE1]"
              >
                Đặt tất cả: Nội bộ (Học sinh)
              </button>
              {classGroups.length > 0 && (
                <div className="w-full min-w-0 sm:w-auto sm:min-w-60">
                  <ClassTargetSelector
                    classGroups={classGroups}
                    compact
                    onChangeTarget={({ targetGrade: g, classGroupId: cid }) => {
                      setTargetGrade(g);
                      setTargetClassGroupId(cid);
                    }}
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={isPending || selectedCount === 0}
              onClick={handleImport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#9B3B2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7F2E23] disabled:opacity-50"
            >
              <UploadCloud className="h-4 w-4" />
              {isPending ? "Đang lưu..." : `Lưu ${selectedCount} file đã chọn vào Web`}
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#EFE8DD]">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-[#FAF7F2] text-[#6B635B] uppercase">
                <tr>
                  <th className="p-2.5">Chọn</th>
                  <th className="p-2.5">Tên file trên Drive</th>
                  <th className="p-2.5">Phân loại</th>
                  <th className="p-2.5">Gắn vào bài giảng</th>
                  <th className="p-2.5">Quyền hiển thị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E9DE]">
                {files.map((row) => (
                  <tr
                    key={row.fileId}
                    className={row.alreadyImported ? "bg-[#FAF7F2]/60 opacity-65" : ""}
                  >
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        disabled={row.alreadyImported}
                        checked={row.selected}
                        onChange={(e) =>
                          updateRow(row.fileId, { selected: e.target.checked })
                        }
                      />
                    </td>
                    <td className="p-2.5 font-medium text-[#1F2421]">
                      <p>{row.name}</p>
                      {row.alreadyImported && (
                        <span className="text-[10px] font-semibold text-[#2F5D50]">
                          ✓ Đã có trên website
                        </span>
                      )}
                    </td>
                    <td className="p-2.5">
                      <select
                        disabled={row.alreadyImported}
                        value={row.category}
                        onChange={(e) =>
                          updateRow(row.fileId, {
                            category: e.target.value as ScannedFileRow["category"],
                          })
                        }
                        className="rounded-lg border border-[#D8CEC0] bg-white px-2 py-1 text-xs"
                      >
                        <option value="LESSON_PLAN">Giáo án / Lý thuyết</option>
                        <option value="WORKSHEET">Phiếu bài tập</option>
                        <option value="ANSWER_KEY">Đáp án</option>
                        <option value="MOCK_EXAM">Đề thi thử</option>
                      </select>
                    </td>
                    <td className="p-2.5">
                      <select
                        disabled={row.alreadyImported}
                        value={row.lessonId}
                        onChange={(e) =>
                          updateRow(row.fileId, { lessonId: e.target.value })
                        }
                        className="max-w-44 rounded-lg border border-[#D8CEC0] bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Tài liệu chung</option>
                        {lessons.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2.5">
                      <button
                        type="button"
                        disabled={row.alreadyImported}
                        onClick={() =>
                          updateRow(row.fileId, { isPublic: !row.isPublic })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          row.isPublic
                            ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                            : "bg-[#EDF5F2] text-[#2F5D50] hover:bg-[#DCECE6]"
                        }`}
                      >
                        {row.isPublic ? (
                          <>
                            <Globe className="h-3 w-3" /> Công khai (Khách)
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3" /> Nội bộ (Học sinh)
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
