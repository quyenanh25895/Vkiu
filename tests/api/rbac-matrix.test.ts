import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetActiveApiUser = vi.fn();

vi.mock("@/lib/auth-guard", () => ({
  getActiveApiUser: () => mockGetActiveApiUser(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    quizAttempt: { findFirst: vi.fn(), findMany: vi.fn() },
    studentNote: { upsert: vi.fn() },
  },
}));

import { GET as exportScoresGET } from "@/app/api/admin/export-scores/route";
import { GET as backupGET } from "@/app/api/admin/backup/route";
import { POST as driveFolderPOST } from "@/app/api/admin/drive-folder/route";
import { POST as notesPOST } from "@/app/api/notes/route";
import { PATCH as autosavePATCH } from "@/app/api/quizzes/[id]/autosave/route";

const student = {
  id: "stu_1",
  fullName: "Học sinh A",
  username: "hsa",
  role: "STUDENT",
  isActive: true,
  classGroupId: "cls_12a",
  classGroup: { gradeLevel: "12" },
};

describe("TC-AUTH-07 / TC-SEC-04: API RBAC & Input Validation Matrix", () => {
  beforeEach(() => {
    mockGetActiveApiUser.mockReset();
  });

  it("blocks GUEST and STUDENT from admin endpoints with 403", async () => {
    for (const actor of [null, student]) {
      mockGetActiveApiUser.mockResolvedValueOnce(actor);
      const r1 = await exportScoresGET(new Request("http://localhost/api/admin/export-scores"));
      expect(r1.status).toBe(403);

      mockGetActiveApiUser.mockResolvedValueOnce(actor);
      const r2 = await backupGET();
      expect(r2.status).toBe(403);

      mockGetActiveApiUser.mockResolvedValueOnce(actor);
      const r3 = await driveFolderPOST(
        new Request("http://localhost/api/admin/drive-folder", {
          method: "POST",
          body: JSON.stringify({ folderUrl: "https://drive.google.com/drive/folders/abc1234567890" }),
        })
      );
      expect(r3.status).toBe(403);
    }
  });

  it("blocks GUEST from student notes and autosave with 401", async () => {
    mockGetActiveApiUser.mockResolvedValueOnce(null);
    const rNotes = await notesPOST(
      new Request("http://localhost/api/notes", {
        method: "POST",
        body: JSON.stringify({ lessonId: "l1", content: "hi" }),
      })
    );
    expect(rNotes.status).toBe(401);

    mockGetActiveApiUser.mockResolvedValueOnce(null);
    const rAuto = await autosavePATCH(
      new Request("http://localhost/api/quizzes/q1/autosave", {
        method: "PATCH",
        body: JSON.stringify({ attemptId: "a1", answers: {} }),
      }),
      { params: Promise.resolve({ id: "q1" }) }
    );
    expect(rAuto.status).toBe(401);
  });

  it("rejects javascript: URL protocol in autosave fileUrl with 400", async () => {
    mockGetActiveApiUser.mockResolvedValueOnce(student);
    const res = await autosavePATCH(
      new Request("http://localhost/api/quizzes/q1/autosave", {
        method: "PATCH",
        body: JSON.stringify({
          attemptId: "a1",
          answers: {
            q1: { text: "Bài làm", fileUrl: "javascript:alert(1)" },
          },
        }),
      }),
      { params: Promise.resolve({ id: "q1" }) }
    );
    expect(res.status).toBe(400);
  });
});
