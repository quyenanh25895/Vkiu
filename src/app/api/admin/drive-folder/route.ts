import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { extractDriveFolderId, getDriveViewUrl } from "@/lib/gdrive";

const scanSchema = z.object({
  folderUrl: z.string().trim().min(5, "Vui lòng dán đường dẫn thư mục Google Drive"),
});

interface DriveScannedFile {
  fileId: string;
  name: string;
  driveUrl: string;
  alreadyImported: boolean;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

async function scanViaGoogleApi(
  folderId: string,
  apiKey: string
): Promise<Array<{ fileId: string; name: string }>> {
  const query = encodeURIComponent(
    `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`
  );
  const fields = encodeURIComponent("files(id,name,mimeType)");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=200&orderBy=name&key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Không thể đọc thư mục qua Google Drive API.");
  }
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string }>;
  };

  return (data.files ?? []).map((f) => ({ fileId: f.id, name: f.name }));
}

async function scanViaEmbeddedView(
  folderId: string
): Promise<Array<{ fileId: string; name: string }>> {
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(
    folderId
  )}#list`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; LopNguVanBot/1.0)",
    },
  });

  if (!res.ok) {
    throw new Error(
      "Không thể truy cập thư mục. Hãy kiểm tra lại thư mục đã bật quyền 'Bất kỳ ai có đường liên kết đều có thể xem'."
    );
  }

  const html = await res.text();

  // Mỗi entry trong embeddedfolderview có dạng:
  // <a href="https://drive.google.com/file/d/FILE_ID/view..." ...>...<div class="flip-entry-title">Ten file.pdf</div>
  const results: Array<{ fileId: string; name: string }> = [];
  const seen = new Set<string>();

  const entryRegex =
    /href="https:\/\/drive\.google\.com\/(?:file|document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]{10,})[^"]*"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g;

  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(html)) !== null) {
    const fileId = match[1];
    const name = decodeHtmlEntities(match[2].trim());
    if (fileId && name && !seen.has(fileId)) {
      seen.add(fileId);
      results.push({ fileId, name });
    }
  }

  return results;
}

export async function POST(req: Request) {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = scanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Link thư mục không hợp lệ" },
        { status: 400 }
      );
    }

    const folderId = extractDriveFolderId(parsed.data.folderUrl);
    if (!folderId) {
      return NextResponse.json(
        {
          error:
            "Không nhận diện được mã thư mục Google Drive. Link hợp lệ có dạng: https://drive.google.com/drive/folders/...",
        },
        { status: 400 }
      );
    }

    const apiKey = process.env.GOOGLE_DRIVE_API_KEY?.trim();
    const rawFiles = apiKey
      ? await scanViaGoogleApi(folderId, apiKey)
      : await scanViaEmbeddedView(folderId);

    if (rawFiles.length === 0) {
      return NextResponse.json(
        {
          files: [],
          warning:
            "Không tìm thấy file nào trong thư mục (hoặc thư mục chưa bật quyền 'Bất kỳ ai có đường liên kết → Người xem').",
        },
        { status: 200 }
      );
    }

    const existing = await prisma.material.findMany({
      where: { driveFileId: { in: rawFiles.map((f) => f.fileId) } },
      select: { driveFileId: true },
    });
    const existingSet = new Set(existing.map((e) => e.driveFileId));

    const files: DriveScannedFile[] = rawFiles.map((f) => ({
      fileId: f.fileId,
      name: f.name,
      driveUrl: getDriveViewUrl(f.fileId),
      alreadyImported: existingSet.has(f.fileId),
    }));

    return NextResponse.json({ folderId, files });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Có lỗi xảy ra khi quét thư mục Google Drive.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
