/**
 * Upstash Redis REST client siêu nhẹ (0 dependency ngoài, tương thích Vercel Serverless).
 * Tự động trả về null/false nếu chưa cấu hình UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN
 * để hệ thống vận hành bình thường 0đ với fallback bộ nhớ nội bộ.
 */

const REDIS_TIMEOUT_MS = 2500;

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token || !/^https:\/\//i.test(url)) return null;
  return { url, token };
}

export function isUpstashConfigured(): boolean {
  return getUpstashConfig() !== null;
}

export async function redisPipeline(
  commands: Array<Array<string | number>>
): Promise<Array<{ result?: unknown; error?: string }> | null> {
  const cfg = getUpstashConfig();
  if (!cfg || commands.length === 0) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);

  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    return Array.isArray(data)
      ? (data as Array<{ result?: unknown; error?: string }>)
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function redisGet<T>(key: string): Promise<T | null> {
  const res = await redisPipeline([["GET", key]]);
  const raw = res?.[0]?.result;
  if (typeof raw !== "string" || !raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function redisSet(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<boolean> {
  const safeTtl = Math.max(1, Math.floor(ttlSeconds));
  const serialized = JSON.stringify(value);
  const res = await redisPipeline([["SET", key, serialized, "EX", safeTtl]]);
  return Boolean(res && !res[0]?.error);
}

export async function redisDel(key: string): Promise<void> {
  await redisPipeline([["DEL", key]]);
}
