import { isUpstashConfigured, redisPipeline } from "@/lib/redis";

/**
 * Bộ giới hạn tần suất (Rate Limiter) 2 chế độ:
 * - Khi có UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN: dùng Upstash Redis phân tán xuyên mọi instance Vercel Serverless.
 * - Khi chưa cấu hình Upstash: tự động fallback sang bộ nhớ trượt in-memory (0đ chi phí).
 * - Hỗ trợ nhận đúng IP thực từ Cloudflare WAF (`cf-connecting-ip`) và Vercel Edge (`x-vercel-forwarded-for`).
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
  // Chỉ tin header cf-connecting-ip khi đã bật Cloudflare Proxy thực sự (tránh spoofing header trên Vercel trực tiếp)
  if (process.env.TRUST_CLOUDFLARE_PROXY === "true") {
    const cfIp = req.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp.slice(0, 64);
  }

  const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp.slice(0, 64);

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const xff = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff) return xff.slice(0, 64);

  return "unknown";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): RateLimitResult {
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

/**
 * Rate limiter phân tán dùng Upstash Redis (nguyên tử INCR + PEXPIRE NX + PTTL),
 * tự động fallback sang `checkRateLimit` trong RAM nếu chưa bật Upstash hoặc Redis lỗi tạm thời.
 */
export async function checkRateLimitAsync(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  if (!isUpstashConfigured()) {
    return checkRateLimit(params);
  }

  const redisKey = `rl:${params.key}`;
  const res = await redisPipeline([
    ["INCR", redisKey],
    ["PEXPIRE", redisKey, params.windowMs, "NX"],
    ["PTTL", redisKey],
  ]);

  const count = Number(res?.[0]?.result);
  const pttl = Number(res?.[2]?.result);

  if (!Number.isFinite(count) || count <= 0) {
    // Fallback an toàn về RAM nếu Upstash timeout/lỗi
    return checkRateLimit(params);
  }

  // Nếu key không có TTL do sự cố trước đó, đặt lại TTL để tránh kẹt vĩnh viễn
  if (!Number.isFinite(pttl) || pttl < 0) {
    void redisPipeline([["PEXPIRE", redisKey, params.windowMs]]);
  }

  if (count > params.limit) {
    const retryAfterMs = Number.isFinite(pttl) && pttl > 0 ? pttl : params.windowMs;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - count),
    retryAfterSeconds: 0,
  };
}
