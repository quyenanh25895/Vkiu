import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  coerceGeminiText,
  extractJsonFromGeminiText,
  GeminiApiError,
  generateWithGeminiFallback,
  getGeminiErrorHttpStatus,
  normalizeGeminiOptionLetter,
} from "@/lib/gemini";

describe("TC-AI: Gemini text & JSON helpers", () => {
  it("extracts JSON cleanly from raw JSON, fenced blocks, and prose-wrapped JSON", () => {
    expect(extractJsonFromGeminiText('{"ok":true}')).toBe('{"ok":true}');
    expect(extractJsonFromGeminiText('```json\n{"a": 1}\n```')).toBe('{"a": 1}');
    expect(extractJsonFromGeminiText('Kết quả:\n{"items":[1,2]}\nHết.')).toBe('{"items":[1,2]}');
  });

  it("coerces safe text without [object Object] and normalizes option letters", () => {
    expect(coerceGeminiText("  abc  ", true)).toBe("abc");
    expect(coerceGeminiText(42)).toBe("42");
    expect(coerceGeminiText({ nested: true })).toBe("");
    expect(coerceGeminiText(null)).toBe("");

    expect(normalizeGeminiOptionLetter("Đáp án: b.")).toBe("B");
    expect(normalizeGeminiOptionLetter("C)")).toBe("C");
    expect(normalizeGeminiOptionLetter("invalid")).toBe("");
  });

  it("maps GeminiErrorCode to expected HTTP status codes", () => {
    expect(getGeminiErrorHttpStatus(new GeminiApiError("x", "AUTH"))).toBe(422);
    expect(getGeminiErrorHttpStatus(new GeminiApiError("x", "RATE_LIMIT"))).toBe(429);
    expect(getGeminiErrorHttpStatus(new GeminiApiError("x", "OVERLOADED"))).toBe(503);
    expect(getGeminiErrorHttpStatus(new GeminiApiError("x", "BAD_REQUEST"))).toBe(400);
    expect(getGeminiErrorHttpStatus(new GeminiApiError("x", "EMPTY"))).toBe(502);
  });
});

describe("TC-AI-01..03: generateWithGeminiFallback resilience", () => {
  const originalFetch = globalThis.fetch;
  const origGeminiModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    delete process.env.GEMINI_MODEL;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (origGeminiModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = origGeminiModel;
    vi.restoreAllMocks();
  });

  it("falls back across 503 -> 404 -> 429 and strips thought parts on success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Service Unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response("Not Found", { status: 404 }))
      .mockResolvedValueOnce(new Response("Rate limit", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    { text: "internal reasoning...", thought: true },
                    { text: '{"score": 8.5}' },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const out = await generateWithGeminiFallback({
      apiKey: "test-key",
      parts: [{ text: "Chấm bài" }],
      responseMimeType: "application/json",
    });

    expect(out).toBe('{"score": 8.5}');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("fails immediately with AUTH on 401/403 without burning fallback calls", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: "API key invalid" } }), { status: 403 })
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      generateWithGeminiFallback({
        apiKey: "bad-key",
        parts: [{ text: "hello" }],
      })
    ).rejects.toMatchObject({ name: "GeminiApiError", code: "AUTH" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws RATE_LIMIT when every fallback model returns 429", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response("Too many", { status: 429 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      generateWithGeminiFallback({
        apiKey: "test-key",
        parts: [{ text: "hello" }],
        totalBudgetMs: 8_000, // keep test fast: skips second-pass sleep (< 10s remaining)
      })
    ).rejects.toMatchObject({ name: "GeminiApiError", code: "RATE_LIMIT" });
  });
});
