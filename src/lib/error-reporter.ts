"use client";

/**
 * Bộ ghi nhận lỗi runtime gọn nhẹ (0 KB thư viện ngoài).
 * - Luôn ghi log rõ ràng trong console trình duyệt.
 * - Nếu đã cấu hình `NEXT_PUBLIC_SENTRY_DSN` trên Vercel, tự động gửi sự kiện lỗi
 *   tới Sentry qua Envelope API (không ảnh hưởng bundle hay tốc độ tải trang).
 */

function parseSentryDsn(dsn: string): {
  envelopeUrl: string;
  publicKey: string;
} | null {
  try {
    const url = new URL(dsn);
    const publicKey = url.username;
    const projectId = url.pathname.replace(/^\/+/, "").split("/")[0];
    if (!publicKey || !projectId || !url.host) return null;
    return {
      envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/?sentry_key=${encodeURIComponent(publicKey)}&sentry_version=7`,
      publicKey,
    };
  } catch {
    return null;
  }
}

function generateEventId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function reportClientError(
  error: Error & { digest?: string },
  context?: { source?: string }
) {
  console.error("[App Error]", {
    source: context?.source ?? "error-boundary",
    message: error.message,
    digest: error.digest,
  });

  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return;

  const parsed = parseSentryDsn(dsn);
  if (!parsed) return;

  try {
    const eventId = generateEventId();
    const sentAt = new Date().toISOString();
    const header = JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn });
    const itemHeader = JSON.stringify({ type: "event" });
    const payload = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: "error",
      environment: process.env.NODE_ENV ?? "production",
      request: {
        url:
          typeof window !== "undefined"
            ? `${window.location.origin}${window.location.pathname}`
            : "",
      },
      tags: {
        source: context?.source ?? "error-boundary",
        ...(error.digest ? { digest: error.digest } : {}),
      },
      exception: {
        values: [
          {
            type: error.name || "Error",
            value: (error.message || "Unknown client error").slice(0, 500),
          },
        ],
      },
    });

    const envelope = `${header}\n${itemHeader}\n${payload}`;
    void fetch(parsed.envelopeUrl, {
      method: "POST",
      body: envelope,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Tuyệt đối không ném lỗi phụ từ bộ báo lỗi
  }
}
