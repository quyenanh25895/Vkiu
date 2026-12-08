/**
 * Script sao lưu tự động hàng ngày (chạy qua GitHub Actions hoặc chạy tay: npx tsx scripts/daily-backup.ts)
 * - Xuất toàn bộ 11 nhóm dữ liệu từ PostgreSQL (ẩn passwordHash, playerToken và các key bí mật)
 * - Nén gzip (.json.gz) giảm ~85% dung lượng
 * - Đẩy lên Google Drive 5 TB ở chế độ RIÊNG TƯ tuyệt đối (action: "backup") qua Apps Script Webhook
 */

import { gzipSync } from "node:zlib";
import { PrismaClient } from "@prisma/client";
import { buildFullBackupPayload } from "../src/lib/backup-export";

const MAX_GZIP_BYTES = 18 * 1024 * 1024; // An toàn dưới giới hạn POST của Apps Script

async function main() {
  const webhookUrl = process.env.DRIVE_UPLOAD_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.DRIVE_UPLOAD_SECRET?.trim();
  const dbUrl = process.env.DATABASE_URL?.trim();

  if (!dbUrl || !webhookUrl || !webhookSecret) {
    const missing = [
      !dbUrl && "DATABASE_URL",
      !webhookUrl && "DRIVE_UPLOAD_WEBHOOK_URL",
      !webhookSecret && "DRIVE_UPLOAD_SECRET",
    ]
      .filter(Boolean)
      .join(", ");

    // Nếu chạy tự động theo lịch cron mà người dùng chưa cài GitHub Secrets -> cảnh báo gọn, không spam email lỗi
    if (process.env.GITHUB_EVENT_NAME === "schedule") {
      console.warn(
        `[Daily Backup] Bỏ qua lượt chạy tự động vì chưa cấu hình GitHub Secrets: ${missing}.`
      );
      return;
    }

    throw new Error(`Thiếu biến môi trường bắt buộc để sao lưu: ${missing}`);
  }

  const prisma = new PrismaClient();
  try {
    const payload = await buildFullBackupPayload(prisma);
    const jsonBuffer = Buffer.from(JSON.stringify(payload), "utf-8");
    const gzipBuffer = gzipSync(jsonBuffer, { level: 9 });

    if (gzipBuffer.byteLength > MAX_GZIP_BYTES) {
      throw new Error(
        `Bản sao lưu nén (${(gzipBuffer.byteLength / 1024 / 1024).toFixed(2)} MB) vượt ngưỡng an toàn Webhook (18 MB).`
      );
    }

    // Đặt tên file theo ngày giờ Việt Nam (UTC+7)
    const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const dateTag = vnNow.toISOString().slice(0, 10);
    const fileName = `sao-luu-quizznv-${dateTag}.json.gz`;

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "follow",
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        secret: webhookSecret,
        action: "backup",
        fileName,
        mimeType: "application/gzip",
        backupBase64: gzipBuffer.toString("base64"),
        keepLastFiles: 30,
      }),
    });

    if (!res.ok) {
      throw new Error(`Google Drive Webhook trả HTTP ${res.status}.`);
    }

    const contentType = res.headers.get("content-type") || "";
    const rawBody = await res.text();
    let data: {
      ok?: boolean;
      privacyEnforced?: boolean;
      fileName?: string;
      folderPath?: string;
      prunedCount?: number;
      error?: string;
    };
    try {
      data = JSON.parse(rawBody) as typeof data;
    } catch {
      throw new Error(
        `Google Drive Webhook không trả về JSON (Content-Type: ${contentType || "unknown"}). Hãy kiểm tra URL kết thúc bằng /exec và quyền truy cập Web App là "Bất kỳ ai (Anyone)".`
      );
    }

    if (!data.ok || !data.privacyEnforced) {
      throw new Error(
        data.error ||
          "Apps Script chưa bật chế độ sao lưu riêng tư (privacyEnforced). Hãy cập nhật file google-apps-script/drive-upload.gs và Deploy phiên bản mới."
      );
    }

    console.log(
      `[Daily Backup] Thành công: ${data.fileName} (${(gzipBuffer.byteLength / 1024).toFixed(1)} KB gzip từ ${(jsonBuffer.byteLength / 1024).toFixed(1)} KB JSON) -> Drive/${data.folderPath} (đã dọn ${data.prunedCount ?? 0} bản cũ).`
    );
    console.log("[Daily Backup] Thống kê bản ghi:", JSON.stringify(payload.counts));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[Daily Backup] Lỗi:", err instanceof Error ? err.message : err);
  process.exit(1);
});
