import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function sanitizeFolderName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return cleaned || fallback;
}

export async function POST(req: Request) {
  const user = await getActiveApiUser();
  if (!user) {
    return NextResponse.json({ error: "Vui lòng đăng nhập" }, { status: 401 });
  }

  const webhookUrl = process.env.DRIVE_UPLOAD_WEBHOOK_URL?.trim();
  const webhookSecret = process.env.DRIVE_UPLOAD_SECRET?.trim();

  if (!webhookUrl || !webhookSecret) {
    return NextResponse.json(
      {
        configured: false,
        error: "Chưa cấu hình DRIVE_UPLOAD_WEBHOOK_URL và DRIVE_UPLOAD_SECRET trong .env",
      },
      { status: 501 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const quizId = String(formData.get("quizId") || "").trim();
    const questionLabel = String(formData.get("questionLabel") || "1").trim();

    if (!file || !quizId) {
      return NextResponse.json(
        { error: "Thiếu tệp tin hoặc mã đề luyện tập." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Tệp vượt quá giới hạn 10 MB." },
        { status: 400 }
      );
    }

    const [studentWithClass, quiz] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        include: { classGroup: true },
      }),
      prisma.quiz.findUnique({
        where: { id: quizId },
        select: { title: true, targetGrade: true },
      }),
    ]);

    if (!quiz) {
      return NextResponse.json({ error: "Không tìm thấy đề luyện tập." }, { status: 404 });
    }

    // Xây dựng cấu trúc thư mục 3 cấp: Khối => Mã lớp => Tên đề (mỗi đề 1 folder riêng)
    const gradeVal =
      studentWithClass?.classGroup?.gradeLevel || quiz.targetGrade || "";
    const gradeFolder = gradeVal ? `Khối ${gradeVal}` : "Chưa phân khối";

    const classFolder = sanitizeFolderName(
      studentWithClass?.classGroup?.classCode ||
        studentWithClass?.classGroup?.name ||
        "Chưa phân lớp",
      "Chưa phân lớp"
    );

    const examFolder = sanitizeFolderName(quiz.title, `Đề-${quizId.slice(0, 6)}`);

    const ext = file.name.includes(".")
      ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
      : ".bin";
    const timeTag = new Date()
      .toISOString()
      .replace(/[-:T]/g, "")
      .slice(0, 12);
    const safeStudentName = sanitizeFolderName(user.fullName, user.username);
    const fileName = `${safeStudentName} - Câu ${questionLabel} - ${timeTag}${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    const gasRes = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: webhookSecret,
        folderPath: [gradeFolder, classFolder, examFolder],
        fileName,
        mimeType: file.type || "application/octet-stream",
        base64Data,
      }),
      redirect: "follow",
    });

    const gasText = await gasRes.text();
    let gasData: {
      ok?: boolean;
      fileId?: string;
      fileName?: string;
      viewUrl?: string;
      folderPath?: string;
      error?: string;
    };

    try {
      gasData = JSON.parse(gasText);
    } catch {
      return NextResponse.json(
        { error: "Google Apps Script trả về định dạng không hợp lệ. Kiểm tra lại quyền triển khai Web App (Anyone)." },
        { status: 502 }
      );
    }

    if (!gasData.ok || !gasData.viewUrl) {
      return NextResponse.json(
        { error: gasData.error || "Không thể lưu file lên Google Drive." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      fileId: gasData.fileId,
      fileUrl: gasData.viewUrl,
      fileName: gasData.fileName || fileName,
      folderPath: gasData.folderPath,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Lỗi khi đẩy bài làm lên Google Drive.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
