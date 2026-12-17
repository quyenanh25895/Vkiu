import { describe, expect, it, afterEach } from "vitest";
import {
  extractDriveFileId,
  extractDriveFolderId,
  getDriveDownloadUrl,
  getDrivePreviewUrl,
  getDriveViewUrl,
} from "@/lib/gdrive";
import {
  formatDuration,
  formatScore,
  formatTargetClassLabel,
  getQuizScaleMax,
  getYouTubeEmbedUrl,
  groupQuestionsBySection,
} from "@/lib/utils";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

describe("TC-CLS-04: Google Drive URL helpers", () => {
  it("extracts File ID from standard Drive URLs and rejects folder links", () => {
    expect(extractDriveFileId("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing")).toBe(
      "1AbCdEfGhIjKlMnOpQr"
    );
    expect(extractDriveFileId("https://docs.google.com/document/d/1DocId1234567890/edit")).toBe(
      "1DocId1234567890"
    );
    expect(extractDriveFileId("https://drive.google.com/open?id=1OpenId1234567890")).toBe(
      "1OpenId1234567890"
    );
    expect(extractDriveFileId("https://drive.google.com/drive/folders/1FolderId1234567890")).toBeNull();
    expect(extractDriveFolderId("https://drive.google.com/drive/u/0/folders/1FolderId1234567890")).toBe(
      "1FolderId1234567890"
    );
    expect(getDrivePreviewUrl("abc123")).toBe("https://drive.google.com/file/d/abc123/preview");
    expect(getDriveDownloadUrl("abc123")).toBe("https://drive.google.com/uc?export=download&id=abc123");
    expect(getDriveViewUrl("abc123")).toBe("https://drive.google.com/file/d/abc123/view");
  });
});

describe("TC-CLS-03 / TC-QUIZ-12: utils.ts helpers", () => {
  it("converts YouTube links to privacy-enhanced embed URLs", () => {
    expect(getYouTubeEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
    );
    expect(getYouTubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0"
    );
    expect(getYouTubeEmbedUrl("https://example.com/not-yt")).toBeNull();
  });

  it("formats 0.25-step Literature scores, scale max, sections, and target labels", () => {
    expect(formatScore(2.75)).toBe("2.75");
    expect(formatScore(8.5)).toBe("8.5");
    expect(formatScore(9)).toBe("9.0");
    expect(formatDuration(125)).toBe("2 phút 05 giây");
    expect(formatTargetClassLabel("12", { name: "Lớp 12A", classCode: "12-A" })).toBe("Lớp 12-A");
    expect(formatTargetClassLabel("12", null)).toBe("Khối 12 (Tất cả mã lớp)");
    expect(formatTargetClassLabel("", null)).toBe("Tất cả các lớp");

    expect(
      getQuizScaleMax([
        { questionType: "ESSAY", maxScore: 3 },
        { questionType: "ESSAY", maxScore: 4 },
      ])
    ).toBe(7);
    expect(getQuizScaleMax([{ questionType: "MCQ", maxScore: 4 }])).toBe(10);

    const groups = groupQuestionsBySection([
      { sectionTitle: "Phần I", sectionPassage: "Đoạn 1", id: 1 },
      { sectionTitle: "Phần I", sectionPassage: "Đoạn 1", id: 2 },
      { sectionTitle: "Phần II", sectionPassage: "Đoạn 2", id: 3 },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].items).toHaveLength(2);
    expect(groups[1].items[0].globalIndex).toBe(2);
  });
});

describe("TC-SEC-05 / TC-SEC-06: rate-limit & IP spoofing protection", () => {
  const originalTrustCf = process.env.TRUST_CLOUDFLARE_PROXY;

  afterEach(() => {
    if (originalTrustCf === undefined) delete process.env.TRUST_CLOUDFLARE_PROXY;
    else process.env.TRUST_CLOUDFLARE_PROXY = originalTrustCf;
  });

  it("enforces sliding window limit and returns Retry-After", () => {
    const key = `test-rl-${Date.now()}-${Math.random()}`;
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000 }).allowed).toBe(true);
    const blocked = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("ignores forged cf-connecting-ip unless TRUST_CLOUDFLARE_PROXY=true", () => {
    delete process.env.TRUST_CLOUDFLARE_PROXY;
    const req = new Request("https://example.com", {
      headers: {
        "cf-connecting-ip": "1.2.3.4",
        "x-vercel-forwarded-for": "9.8.7.6",
      },
    });
    expect(getClientIp(req)).toBe("9.8.7.6");

    process.env.TRUST_CLOUDFLARE_PROXY = "true";
    expect(getClientIp(req)).toBe("1.2.3.4");
  });
});
