import { isUpstashConfigured, redisDel, redisGet, redisSet } from "@/lib/redis";

/**
 * Bộ nhớ đệm 2 tầng (Upstash Redis phân tán + L1 RAM giới hạn 300 khóa).
 * Giúp chịu tải hàng trăm học sinh poll trạng thái phòng chơi / tải dữ liệu cùng lúc
 * mà không gây nghẽn Connection Pool của Supabase PostgreSQL.
 */

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

const MAX_MEMORY_ENTRIES = 300;
const memoryCache = new Map<string, MemoryEntry>();

function pruneMemoryCache(now: number) {
  if (memoryCache.size < MAX_MEMORY_ENTRIES) return;
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(k);
    }
  }
  while (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const firstKey = memoryCache.keys().next().value;
    if (!firstKey) break;
    memoryCache.delete(firstKey);
  }
}

export async function getOrSetCache<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const safeTtlMs = Math.max(1, Math.floor(ttlSeconds)) * 1000;

  // 1. Kiểm tra L1 RAM (cực nhanh trong cùng instance)
  const mem = memoryCache.get(key);
  if (mem && mem.expiresAt > now) {
    return mem.value as T;
  }

  // 2. Kiểm tra L2 Upstash Redis (xuyên toàn bộ instance Serverless)
  if (isUpstashConfigured()) {
    const cached = await redisGet<T>(key);
    if (cached !== null) {
      pruneMemoryCache(now);
      memoryCache.set(key, { value: cached, expiresAt: now + Math.min(safeTtlMs, 5000) });
      return cached;
    }
  }

  // 3. Cache miss -> gọi fetcher gốc và lưu đệm
  const fresh = await fetcher();
  pruneMemoryCache(Date.now());
  memoryCache.set(key, { value: fresh, expiresAt: Date.now() + safeTtlMs });

  if (isUpstashConfigured()) {
    // Await để đảm bảo Serverless Lambda không bị đóng băng trước khi ghi xong xuống Upstash (redisSet đã có timeout & try/catch an toàn)
    await redisSet(key, fresh, ttlSeconds);
  }

  return fresh;
}

export async function invalidateCache(key: string): Promise<void> {
  memoryCache.delete(key);
  if (isUpstashConfigured()) {
    await redisDel(key);
  }
}
