import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { formatDateTimeVN, formatDuration } from "@/lib/utils";

function csvEscape(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: Request) {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const quizId = searchParams.get("quizId")?.trim() || undefined;

  const attempts = await prisma.quizAttempt.findMany({
    where: {
      status: "SUBMITTED",
      ...(quizId ? { quizId } : {}),
    },
    include: {
      user: {
        select: {
          fullName: true,
          username: true,
          classGroup: { select: { name: true, gradeLevel: true, classCode: true } },
        },
      },
      quiz: { select: { title: true } },
    },
    orderBy: [{ submittedAt: "desc" }],
  });

  const headers = [
    "STT",
    "Họ và tên",
    "Tên đăng nhập",
    "Khối",
    "Mã lớp",
    "Tên lớp",
    "Đề luyện tập",
    "Điểm số",
    "Trạng thái chấm",
    "Thời gian làm",
    "Thời điểm nộp",
    "Nhận xét của giáo viên",
  ];

  const rows = attempts.map((sub, idx) => [
    idx + 1,
    sub.user.fullName,
    sub.user.username,
    sub.user.classGroup?.gradeLevel ? `Khối ${sub.user.classGroup.gradeLevel}` : "",
    sub.user.classGroup?.classCode ?? "",
    sub.user.classGroup?.name ?? "",
    sub.quiz.title,
    sub.gradingStatus === "PENDING_REVIEW" ? "Chờ chấm" : sub.score.toFixed(1),
    sub.gradingStatus === "PENDING_REVIEW" ? "Chờ chấm tự luận" : "Đã chấm",
    formatDuration(sub.durationSeconds),
    formatDateTimeVN(sub.submittedAt),
    sub.teacherFeedback,
  ]);

  // Thêm UTF-8 BOM (\uFEFF) để Microsoft Excel mở tiếng Việt không bị lỗi font
  const csvBody =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");

  const dateTag = new Date().toISOString().slice(0, 10);
  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bang-diem-lop-ngu-van-${dateTag}.csv"`,
    },
  });
}
