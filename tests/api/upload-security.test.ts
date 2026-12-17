import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetActiveApiUser = vi.fn();
const mockQuizFindUnique = vi.fn();

vi.mock("@/lib/auth-guard", () => ({
  getActiveApiUser: () => mockGetActiveApiUser(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    quiz: {
      findUnique: (...args: unknown[]) => mockQuizFindUnique(...args),
    },
  },
}));

import { POST } from "@/app/api/submissions/upload/route";

function makeUploadRequest(params: {
  fileContent?: Uint8Array | string;
  fileName?: string;
  fileType?: string;
  quizId?: string;
  questionLabel?: string;
}) {
  const form = new FormData();
  if (params.fileContent !== undefined) {
    const bytes =
      typeof params.fileContent === "string"
        ? new TextEncoder().encode(params.fileContent)
        : params.fileContent;
    const blob = new Blob([bytes as BlobPart], { type: params.fileType ?? "application/pdf" });
    form.append("file", new File([blob], params.fileName ?? "bai-lam.pdf", { type: params.fileType ?? "application/pdf" }));
  }
  if (params.quizId !== undefined) form.append("quizId", params.quizId);
  if (params.questionLabel !== undefined) form.append("questionLabel", params.questionLabel);

  return new Request("http://localhost/api/submissions/upload", {
    method: "POST",
    body: form,
  });
}

const student12A = {
  id: "stu_12a_1",
  fullName: "Nguyễn Văn A",
  username: "hs12a",
  role: "STUDENT",
  isActive: true,
  classGroupId: "cls_12a",
  classGroup: { name: "Lớp 12A", classCode: "12-A", gradeLevel: "12" },
};

const student9A = {
  id: "stu_9a_1",
  fullName: "Trần Thị B",
  username: "hs9a",
  role: "STUDENT",
  isActive: true,
  classGroupId: "cls_9a",
  classGroup: { name: "Lớp 9A", classCode: "9-A", gradeLevel: "9" },
};

const openQuiz12A = {
  title: "Đề kiểm tra Ngữ văn 12",
  isGameOnly: false,
  targetGrade: "12",
  classGroupId: "cls_12a",
  openAt: new Date(Date.now() - 60_000),
  closeAt: new Date(Date.now() + 600_000),
  course: null,
};

describe("TC-SEC-01..03: /api/submissions/upload security contract", () => {
  const originalFetch = globalThis.fetch;
  const origWebhook = process.env.DRIVE_UPLOAD_WEBHOOK_URL;
  const origSecret = process.env.DRIVE_UPLOAD_SECRET;
  const origUpstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const origUpstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    process.env.DRIVE_UPLOAD_WEBHOOK_URL = "https://script.google.com/macros/s/fake/exec";
    process.env.DRIVE_UPLOAD_SECRET = "secret-test";
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    mockGetActiveApiUser.mockReset();
    mockQuizFindUnique.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (origWebhook === undefined) delete process.env.DRIVE_UPLOAD_WEBHOOK_URL;
    else process.env.DRIVE_UPLOAD_WEBHOOK_URL = origWebhook;
    if (origSecret === undefined) delete process.env.DRIVE_UPLOAD_SECRET;
    else process.env.DRIVE_UPLOAD_SECRET = origSecret;
    if (origUpstashUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = origUpstashUrl;
    if (origUpstashToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = origUpstashToken;
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockGetActiveApiUser.mockResolvedValueOnce(null);
    const res = await POST(makeUploadRequest({ fileContent: "%PDF-1.4 ok", quizId: "q1" }));
    expect(res.status).toBe(401);
  });

  it("blocks cross-class IDOR upload with 403", async () => {
    mockGetActiveApiUser.mockResolvedValueOnce(student9A);
    mockQuizFindUnique.mockResolvedValueOnce(openQuiz12A);
    const res = await POST(makeUploadRequest({ fileContent: "%PDF-1.4 ok", quizId: "q12a" }));
    expect(res.status).toBe(403);
  });

  it("blocks STUDENT upload before openAt or after closeAt with 403", async () => {
    mockGetActiveApiUser.mockResolvedValueOnce({ ...student12A, id: "stu_window_1" });
    mockQuizFindUnique.mockResolvedValueOnce({
      ...openQuiz12A,
      openAt: new Date(Date.now() + 300_000),
    });
    const resEarly = await POST(makeUploadRequest({ fileContent: "%PDF-1.4 ok", quizId: "q12a" }));
    expect(resEarly.status).toBe(403);

    mockGetActiveApiUser.mockResolvedValueOnce({ ...student12A, id: "stu_window_2" });
    mockQuizFindUnique.mockResolvedValueOnce({
      ...openQuiz12A,
      closeAt: new Date(Date.now() - 10_000),
    });
    const resLate = await POST(makeUploadRequest({ fileContent: "%PDF-1.4 ok", quizId: "q12a" }));
    expect(resLate.status).toBe(403);
  });

  it("rejects disallowed extensions, MIME mismatches, and fake magic bytes with 400", async () => {
    mockGetActiveApiUser.mockResolvedValue({ ...student12A, id: "stu_magic_1" });
    mockQuizFindUnique.mockResolvedValue(openQuiz12A);

    const resExe = await POST(
      makeUploadRequest({ fileContent: "MZfake", fileName: "virus.exe", fileType: "application/octet-stream", quizId: "q12a" })
    );
    expect(resExe.status).toBe(400);

    const resMime = await POST(
      makeUploadRequest({ fileContent: "%PDF-1.4", fileName: "x.pdf", fileType: "text/html", quizId: "q12a" })
    );
    expect(resMime.status).toBe(400);

    const resFakePdf = await POST(
      makeUploadRequest({ fileContent: "<html>alert(1)</html>", fileName: "fake.pdf", fileType: "application/pdf", quizId: "q12a" })
    );
    expect(resFakePdf.status).toBe(400);
  });

  it("uploads valid PDF cleanly and returns 504 on Drive webhook timeout", async () => {
    mockGetActiveApiUser.mockResolvedValueOnce({ ...student12A, id: "stu_ok_1" });
    mockQuizFindUnique.mockResolvedValueOnce(openQuiz12A);
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: true, fileId: "drv_1", viewUrl: "https://drive.google.com/file/d/drv_1/view" }),
        { status: 200 }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const okRes = await POST(
      makeUploadRequest({ fileContent: "%PDF-1.7 valid body", fileName: "bai.pdf", quizId: "q12a", questionLabel: "   " })
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as { ok: boolean; fileUrl: string };
    expect(json.ok).toBe(true);
    expect(json.fileUrl).toContain("drv_1");

    // Timeout -> 504
    mockGetActiveApiUser.mockResolvedValueOnce({ ...student12A, id: "stu_timeout_1" });
    mockQuizFindUnique.mockResolvedValueOnce(openQuiz12A);
    const timeoutErr = new Error("timed out");
    timeoutErr.name = "TimeoutError";
    globalThis.fetch = vi.fn().mockRejectedValueOnce(timeoutErr) as unknown as typeof fetch;

    const timeoutRes = await POST(
      makeUploadRequest({ fileContent: "%PDF-1.7 valid body", fileName: "bai.pdf", quizId: "q12a" })
    );
    expect(timeoutRes.status).toBe(504);
  });
});
