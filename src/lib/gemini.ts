/**
 * Helper gọi Gemini API có tự động retry khi gặp 503/429 (quá tải tạm thời)
 * và tự động chuyển sang model dự phòng nếu model chính đang bận.
 */

const DEFAULT_FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.8-flash-lite",
  "gemini-flash-latest",
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateWithGeminiFallback(options: {
  apiKey: string;
  parts: Array<Record<string, unknown>>;
  responseMimeType?: string;
  temperature?: number;
}): Promise<string> {
  const customModel = process.env.GEMINI_MODEL?.trim();
  const models = customModel
    ? [customModel, ...DEFAULT_FALLBACK_MODELS.filter((m) => m !== customModel)]
    : DEFAULT_FALLBACK_MODELS;

  let lastError = "Không thể kết nối Gemini API.";

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(options.apiKey)}`;

    // Thử tối đa 2 lần cho mỗi model khi gặp 503/429
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: options.parts }],
          generationConfig: {
            temperature: options.temperature ?? 0.15,
            ...(options.responseMimeType
              ? { responseMimeType: options.responseMimeType }
              : {}),
          },
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? "")
            .join("")
            .trim() ?? "";

        if (text) return text;
        lastError = `Model ${model} không trả về nội dung.`;
        break;
      }

      const errText = await res.text();
      lastError = `Gemini API (${model}) lỗi ${res.status}: ${errText.slice(0, 180)}`;

      // Nếu 503 (high demand) hoặc 429 (rate limit): đợi 1.5s rồi thử lại 1 lần, sau đó chuyển model dự phòng
      if (res.status === 503 || res.status === 429) {
        if (attempt === 0) {
          await sleep(1500);
          continue;
        }
        break; // chuyển sang model tiếp theo
      }

      // Nếu 404 (model không tồn tại cho key này): bỏ qua ngay và thử model tiếp theo
      if (res.status === 404) {
        break;
      }

      // Các lỗi khác (400, 401, 403...) thì dừng ngay
      throw new Error(lastError);
    }
  }

  throw new Error(
    `Hệ thống Gemini đang quá tải tạm thời. Vui lòng thử lại sau vài giây. (${lastError})`
  );
}
