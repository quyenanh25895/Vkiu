/**
 * Helper gọi Gemini API với chuỗi model GA dự phòng, kiểm soát timeout/ngân sách thời gian,
 * tự động bỏ qua model 404/503/429 để chuyển ngay sang model khả dụng,
 * lọc bỏ phần thought của model thinking và trích xuất JSON an toàn.
 */

interface GeminiModelSpec {
  id: string;
  thinkingLevel?: "MINIMAL" | "LOW";
  textOnly?: boolean;
  maxOutputTokensCap?: number;
}

const DEFAULT_FALLBACK_MODELS: GeminiModelSpec[] = [
  { id: "gemini-3.1-flash-lite" },
  { id: "gemini-3.5-flash-lite" },
  { id: "gemini-3-flash-preview", thinkingLevel: "MINIMAL" },
  { id: "gemini-4-hydrogen", thinkingLevel: "LOW" },
  { id: "gemini-flash-lite-latest" },
  { id: "gemma-4-31b-it", textOnly: true, maxOutputTokensCap: 8_192 },
  { id: "gemma-4-26b-a4b-it", textOnly: true, maxOutputTokensCap: 8_192 },
];

const DEFAULT_TOTAL_BUDGET_MS = 48_000;
const DEFAULT_PER_REQUEST_TIMEOUT_MS = 18_000;
const MIN_REMAINING_MS_FOR_CALL = 4_000;
const MIN_REMAINING_MS_FOR_SECOND_PASS = 10_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 16_384;

export type GeminiErrorCode =
  | "AUTH"
  | "RATE_LIMIT"
  | "OVERLOADED"
  | "BAD_REQUEST"
  | "EMPTY";

export class GeminiApiError extends Error {
  readonly code: GeminiErrorCode;

  constructor(message: string, code: GeminiErrorCode) {
    super(message);
    this.name = "GeminiApiError";
    this.code = code;
  }
}

export function getGeminiErrorHttpStatus(err: GeminiApiError): number {
  switch (err.code) {
    case "AUTH":
      return 422;
    case "RATE_LIMIT":
      return 429;
    case "OVERLOADED":
      return 503;
    case "BAD_REQUEST":
      return 400;
    case "EMPTY":
    default:
      return 502;
  }
}

/**
 * Chuẩn hóa đáp án trắc nghiệm ("A", "a.", "Đáp án B") về 1 chữ cái A/B/C/D hoặc "".
 */
export function normalizeGeminiOptionLetter(value: unknown): string {
  if (typeof value !== "string") return "";
  const match = value
    .trim()
    .toUpperCase()
    .match(/^(?:ĐÁP ÁN\s*:?\s*)?([ABCD])(?:[.\)\s:]|$)/);
  return match ? match[1] : "";
}

/**
 * Chỉ ép chuỗi cho string/number; bỏ qua null/object/array để không tạo ra "[object Object]".
 */
export function coerceGeminiText(value: unknown, trim = false): string {
  if (typeof value === "string") return trim ? value.trim() : value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseGeminiErrorMessage(rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { message?: string; status?: string };
    };
    const msg = parsed.error?.message?.trim();
    if (msg) return msg.slice(0, 200);
  } catch {
    // fallback plain text
  }
  return rawText.replace(/\s+/g, " ").trim().slice(0, 200);
}

function buildModelQueue(
  customModel: string | undefined,
  hasInlineMedia: boolean
): GeminiModelSpec[] {
  let baseQueue = DEFAULT_FALLBACK_MODELS;
  if (customModel) {
    const existing = DEFAULT_FALLBACK_MODELS.find((m) => m.id === customModel);
    const first: GeminiModelSpec = existing ?? {
      id: customModel,
      ...(customModel.startsWith("gemini-4-")
        ? { thinkingLevel: "LOW" as const }
        : {}),
      ...(customModel.startsWith("gemma-")
        ? { textOnly: true, maxOutputTokensCap: 8_192 }
        : {}),
    };
    baseQueue = [first, ...DEFAULT_FALLBACK_MODELS.filter((m) => m.id !== customModel)];
  }

  return hasInlineMedia ? baseQueue.filter((m) => !m.textOnly) : baseQueue;
}

/**
 * Trích chuỗi JSON hợp lệ từ output của Gemini:
 * Ưu tiên parse trực tiếp trước để tránh cắt nhầm code fence ``` nằm bên trong nội dung Markdown.
 */
export function extractJsonFromGeminiText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;

  try {
    JSON.parse(trimmed);
    return trimmed;
  } catch {
    // Tiếp tục thử gỡ code fence hoặc văn bản thừa bao ngoài
  }

  const wholeFence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  if (wholeFence?.[1]) {
    return wholeFence[1].trim();
  }

  const firstObj = trimmed.indexOf("{");
  const firstArr = trimmed.indexOf("[");
  let start = -1;
  let openChar = "{";
  let closeChar = "}";

  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    openChar = "{";
    closeChar = "}";
  } else if (firstArr !== -1) {
    start = firstArr;
    openChar = "[";
    closeChar = "]";
  }

  if (start !== -1) {
    const end = trimmed.lastIndexOf(closeChar);
    if (end > start && trimmed[start] === openChar) {
      const candidate = trimmed.slice(start, end + 1).trim();
      try {
        JSON.parse(candidate);
        return candidate;
      } catch {
        // Fallback sang fenced block nếu còn
      }
    }
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  return trimmed;
}

interface SingleCallResult {
  ok: boolean;
  text?: string;
  retryable?: boolean;
  rateLimited?: boolean;
  effectiveSpec: GeminiModelSpec;
  fatalError?: GeminiApiError;
  errorSummary?: string;
}

async function callSingleGeminiModel(
  spec: GeminiModelSpec,
  options: {
    apiKey: string;
    parts: Array<Record<string, unknown>>;
    responseMimeType?: string;
    temperature: number;
    maxOutputTokens: number;
    timeoutMs: number;
  }
): Promise<SingleCallResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    spec.id
  )}:generateContent`;

  const effectiveMaxOutputTokens = spec.maxOutputTokensCap
    ? Math.min(options.maxOutputTokens, spec.maxOutputTokensCap)
    : options.maxOutputTokens;

  const generationConfig: Record<string, unknown> = {
    temperature: options.temperature,
    maxOutputTokens: effectiveMaxOutputTokens,
    ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
    ...(spec.thinkingLevel
      ? { thinkingConfig: { thinkingLevel: spec.thinkingLevel } }
      : {}),
  };

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      signal: AbortSignal.timeout(options.timeoutMs),
      body: JSON.stringify({
        contents: [{ parts: options.parts }],
        generationConfig,
      }),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      retryable: true,
      effectiveSpec: spec,
      errorSummary: isTimeout
        ? `Gemini (${spec.id}) quá thời gian phản hồi (${Math.round(options.timeoutMs / 1000)}s)`
        : `Lỗi mạng khi gọi Gemini (${spec.id})`,
    };
  }

  if (res.ok) {
    let data: {
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
      promptFeedback?: { blockReason?: string };
    };
    try {
      data = (await res.json()) as typeof data;
    } catch {
      return {
        ok: false,
        retryable: true,
        effectiveSpec: spec,
        errorSummary: `Gemini (${spec.id}) trả về dữ liệu phản hồi không hợp lệ`,
      };
    }

    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    // Bỏ qua các thought part của model thinking để không trộn suy luận vào kết quả JSON/văn bản
    const text = parts
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (
      candidate?.finishReason === "MAX_TOKENS" &&
      options.responseMimeType === "application/json"
    ) {
      return {
        ok: false,
        retryable: false,
        effectiveSpec: spec,
        errorSummary: `Gemini (${spec.id}) bị cắt ngắn JSON do vượt giới hạn độ dài đầu ra (MAX_TOKENS)`,
      };
    }

    if (text) {
      return { ok: true, text, effectiveSpec: spec };
    }

    const reason =
      data.promptFeedback?.blockReason || candidate?.finishReason || "EMPTY";
    return {
      ok: false,
      retryable: reason !== "SAFETY" && reason !== "PROHIBITED_CONTENT",
      effectiveSpec: spec,
      errorSummary: `Gemini (${spec.id}) không trả về nội dung (${reason})`,
    };
  }

  const rawErr = await res.text().catch(() => "");
  const cleanErr = parseGeminiErrorMessage(rawErr);

  // Kiểm tra lỗi API Key trước tiên để không rơi nhầm vào nhánh retry/fallback
  if (
    res.status === 401 ||
    res.status === 403 ||
    (res.status === 400 && /api[_ ]?key/i.test(cleanErr))
  ) {
    return {
      ok: false,
      effectiveSpec: spec,
      fatalError: new GeminiApiError(
        `GEMINI_API_KEY không hợp lệ hoặc bị từ chối quyền truy cập (${res.status}). Hãy kiểm tra lại biến GEMINI_API_KEY trên Vercel / .env.`,
        "AUTH"
      ),
    };
  }

  // Nếu model không hỗ trợ thinkingConfig, bỏ thinkingLevel và thử lại 1 lần
  if (res.status === 400 && spec.thinkingLevel && /thinking/i.test(cleanErr)) {
    const withoutThinking: GeminiModelSpec = { ...spec };
    delete withoutThinking.thinkingLevel;
    return callSingleGeminiModel(withoutThinking, options);
  }

  // Nếu model dự phòng textOnly (VD: Gemma) báo 400 khi có responseMimeType, thử lại 1 lần không bật JSON mode
  if (res.status === 400 && spec.textOnly && options.responseMimeType) {
    return callSingleGeminiModel(spec, {
      ...options,
      responseMimeType: undefined,
    });
  }

  // Nếu model dự phòng textOnly vẫn báo 400 do cấu hình riêng, bỏ qua sang model tiếp theo
  if (res.status === 400 && spec.textOnly) {
    return {
      ok: false,
      retryable: false,
      effectiveSpec: spec,
      errorSummary: `Model ${spec.id} không hỗ trợ cấu hình này (400)`,
    };
  }

  // 404: Model không tồn tại hoặc đã ngừng hỗ trợ -> bỏ qua sang model tiếp theo ngay
  if (res.status === 404) {
    return {
      ok: false,
      retryable: false,
      effectiveSpec: spec,
      errorSummary: `Model ${spec.id} không khả dụng (404)`,
    };
  }

  // 429: Chạm giới hạn quota/tần suất -> chuyển ngay sang model dự phòng có quota riêng
  if (res.status === 429) {
    return {
      ok: false,
      retryable: true,
      rateLimited: true,
      effectiveSpec: spec,
      errorSummary: `Gemini (${spec.id}) chạm giới hạn lượt gọi (429)`,
    };
  }

  // 500/502/503/504: Quá tải tạm thời -> chuyển ngay sang model dự phòng
  if (res.status >= 500) {
    return {
      ok: false,
      retryable: true,
      effectiveSpec: spec,
      errorSummary: `Gemini (${spec.id}) tạm bận (${res.status})`,
    };
  }

  // Các lỗi 4xx khác (ví dụ file PDF/ảnh hỏng hoặc vượt kích thước inline của Gemini)
  return {
    ok: false,
    effectiveSpec: spec,
    fatalError: new GeminiApiError(
      `Gemini không xử lý được dữ liệu đầu vào (${res.status}): ${cleanErr}`,
      "BAD_REQUEST"
    ),
  };
}

export async function generateWithGeminiFallback(options: {
  apiKey: string;
  parts: Array<Record<string, unknown>>;
  responseMimeType?: string;
  temperature?: number;
  maxOutputTokens?: number;
  totalBudgetMs?: number;
  perRequestTimeoutMs?: number;
}): Promise<string> {
  const customModel = process.env.GEMINI_MODEL?.trim();
  const hasInlineMedia = options.parts.some((p) =>
    Boolean(p.inline_data || p.inlineData || p.file_data || p.fileData)
  );
  const models = buildModelQueue(customModel, hasInlineMedia);
  const deadline = Date.now() + (options.totalBudgetMs ?? DEFAULT_TOTAL_BUDGET_MS);
  const perRequestTimeoutMs =
    options.perRequestTimeoutMs ?? DEFAULT_PER_REQUEST_TIMEOUT_MS;
  const temperature = options.temperature ?? 0.15;
  const maxOutputTokens = options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;

  let lastError = "Không thể kết nối Gemini API.";
  let sawRateLimit = false;
  let sawOverloaded = false;
  const retryableModels: GeminiModelSpec[] = [];

  // Vòng 1: Chuyển ngay sang model dự phòng khác khi gặp 404/429/503/timeout
  for (const spec of models) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < MIN_REMAINING_MS_FOR_CALL) break;

    const result = await callSingleGeminiModel(spec, {
      apiKey: options.apiKey,
      parts: options.parts,
      responseMimeType: options.responseMimeType,
      temperature,
      maxOutputTokens,
      timeoutMs: Math.min(perRequestTimeoutMs, remainingMs),
    });

    if (result.ok && result.text) {
      return result.text;
    }
    if (result.fatalError) {
      throw result.fatalError;
    }
    if (result.errorSummary) {
      lastError = result.errorSummary;
    }
    if (result.rateLimited) {
      sawRateLimit = true;
    }
    if (result.retryable) {
      if (!result.rateLimited) {
        sawOverloaded = true;
      }
      retryableModels.push(result.effectiveSpec);
    }
  }

  // Vòng 2: Chỉ thử lại 1 lượt ngắn nếu còn đủ ngân sách thời gian
  if (
    retryableModels.length > 0 &&
    deadline - Date.now() >= MIN_REMAINING_MS_FOR_SECOND_PASS
  ) {
    await sleep(1_500);
    for (const spec of retryableModels) {
      const remainingMs = deadline - Date.now();
      if (remainingMs < MIN_REMAINING_MS_FOR_CALL) break;

      const result = await callSingleGeminiModel(spec, {
        apiKey: options.apiKey,
        parts: options.parts,
        responseMimeType: options.responseMimeType,
        temperature,
        maxOutputTokens,
        timeoutMs: Math.min(perRequestTimeoutMs, remainingMs),
      });

      if (result.ok && result.text) {
        return result.text;
      }
      if (result.fatalError) {
        throw result.fatalError;
      }
      if (result.errorSummary) {
        lastError = result.errorSummary;
      }
    }
  }

  if (sawRateLimit && !sawOverloaded) {
    throw new GeminiApiError(
      `GEMINI_API_KEY đang chạm giới hạn lượt gọi miễn phí (429). Vui lòng đợi 30–60 giây rồi thử lại. (${lastError})`,
      "RATE_LIMIT"
    );
  }

  if (sawRateLimit) {
    throw new GeminiApiError(
      `Hệ thống Gemini đang bận hoặc chạm giới hạn lượt gọi tạm thời. Vui lòng thử lại sau 20–30 giây. (${lastError})`,
      "RATE_LIMIT"
    );
  }

  if (sawOverloaded) {
    throw new GeminiApiError(
      `Hệ thống Gemini đang quá tải tạm thời. Vui lòng thử lại sau vài giây. (${lastError})`,
      "OVERLOADED"
    );
  }

  throw new GeminiApiError(
    `Không nhận được nội dung hợp lệ từ Gemini AI. Vui lòng thử lại. (${lastError})`,
    "EMPTY"
  );
}
