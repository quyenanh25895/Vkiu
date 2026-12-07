/**
 * Bộ giới hạn tần suất (Rate Limiter) gọn nhẹ theo cửa sổ trượt (sliding window)
 * cho các API công khai & nhạy cảm ở Giai đoạn 1.
 *
 * Lưu ý kiến trúc: Chạy in-memory theo từng instance Vercel Serverless để chặn
 * spam cơ bản với 0 đồng chi phí hạ tầng; ở Giai đoạn 3 có thể thay lõi lưu trữ
 * bằng Upstash Redis mà không cần sửa chữ ký gọi hàm.
 */

interface RateLimitBucket {
  timestamps: number[];
  windowMs: number;
}

const MAX_KEYS = 5000;
const store = new Map<string, RateLimitBucket>();

function pruneStale(now: number) {
  if (store.size < MAX_KEYS) return;
  for (const [key, bucket] of store.entries()) {
    const fresh = bucket.timestamps.filter((t) => now - t < bucket.windowMs);
    if (fresh.length === 0) {
      store.delete(key);
    } else {
      bucket.timestamps = fresh;
    }
  }
  while (store.size >= MAX_KEYS) {
    const firstKey = store.keys().next().value;
    if (!firstKey) break;
    store.delete(firstKey);
  }
}

export function getClientIp(req: Request): string {
  // Ưu tiên header đáng tin cậy từ Vercel Edge trước khi fallback sang x-forwarded-for
  const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const xff = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff) return xff.slice(0, 64);

  return "unknown";
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  pruneStale(now);

  const existing = store.get(params.key);
  const recent = existing
    ? existing.timestamps.filter((t) => now - t < params.windowMs)
    : [];

  if (recent.length >= params.limit) {
    const oldest = recent[0] ?? now;
    const retryAfterMs = Math.max(1000, params.windowMs - (now - oldest));
    store.set(params.key, { timestamps: recent, windowMs: params.windowMs });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  recent.push(now);
  store.set(params.key, { timestamps: recent, windowMs: params.windowMs });
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - recent.length),
    retryAfterSeconds: 0,
  };
}
