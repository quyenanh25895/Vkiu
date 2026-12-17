import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { canUserAccessQuiz } from "@/lib/quiz-access";
import { checkRateLimitAsync } from "@/lib/rate-limit";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const WEBHOOK_TIMEOUT_MS = 25_000;

interface AllowedFileSpec {
  mime: string;
  acceptedMimes: ReadonlySet<string>;
  matchesMagic: (buf: Buffer) => boolean;
}

const ALLOWED_EXTENSIONS: Record<string, AllowedFileSpec> = {
  ".pdf": {
    mime: "application/pdf",
    acceptedMimes: new Set(["application/pdf"]),
    matchesMagic: (b) => b.length >= 5 && b.subarray(0, 5).toString("ascii") === "%PDF-",
  },
  ".doc": {
    mime: "application/msword",
    acceptedMimes: new Set(["application/msword"]),
    matchesMagic: (b) =>
      b.length >= 4 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0,
  },
  ".docx": {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    acceptedMimes: new Set([
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ]),
    matchesMagic: (b) =>
      b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04,
  },
  ".jpg": {
    mime: "image/jpeg",
    acceptedMimes: new Set(["image/jpeg", "image/jpg"]),
    matchesMagic: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  ".jpeg": {
    mime: "image/jpeg",
    acceptedMimes: new Set(["image/jpeg", "image/jpg"]),
    matchesMagic: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  ".png": {
    mime: "image/png",
    acceptedMimes: new Set(["image/png"]),
    matchesMagic: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  ".webp": {
    mime: "image/webp",
    acceptedMimes: new Set(["image/webp"]),
    matchesMagic: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString("ascii") === "RIFF" &&
      b.subarray(8, 12).toString("ascii") === "WEBP",
  },
};

const uploadMetaSchema = z.object({
  quizId: z.string().trim().min(1).max(100),
  questionLabel: z.string().trim().min(1).max(30),
});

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

  const rate = await checkRateLimitAsync({
    key: `submission-upload:${user.id}`,
    limit: 20,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Bạn đang tải tệp quá nhanh. Vui lòng thử lại sau ít phút." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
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

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu tải tệp không hợp lệ (multipart/form-data)." },
      { status: 400 }
    );
  }

  try {
    const rawFile = formData.get("file");
    const file = rawFile instanceof File ? rawFile : null;
    const rawQuizId = formData.get("quizId");
    const rawQuestionLabel = formData.get("questionLabel");

    const metaParsed = uploadMetaSchema.safeParse({
      quizId: typeof rawQuizId === "string" ? rawQuizId : "",
      questionLabel:
        typeof rawQuestionLabel === "string" && rawQuestionLabel.trim()
          ? rawQuestionLabel.trim()
          : "1",
    });

    if (!file || file.size === 0 || !metaParsed.success) {
      return NextResponse.json(
        { error: "Thiếu tệp tin hoặc mã đề luyện tập hợp lệ." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Tệp vượt quá giới hạn 10 MB." },
        { status: 400 }
      );
    }

    const ext = file.name.includes(".")
      ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
      : "";
    const fileSpec = ALLOWED_EXTENSIONS[ext];
    if (!fileSpec) {
      return NextResponse.json(
        { error: "Chỉ hỗ trợ nộp tệp PDF, Word (.doc/.docx) hoặc ảnh (.jpg/.png/.webp)." },
        { status: 400 }
      );
    }

    const declaredMime = (file.type || "").toLowerCase().trim();
    if (
      declaredMime &&
      declaredMime !== "application/octet-stream" &&
      !fileSpec.acceptedMimes.has(declaredMime)
    ) {
      return NextResponse.json(
        { error: "Định dạng MIME không khớp với phần mở rộng tệp tin." },
        { status: 400 }
      );
    }

    const { quizId, questionLabel } = metaParsed.data;
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      select: {
        title: true,
        isGameOnly: true,
        targetGrade: true,
        classGroupId: true,
        openAt: true,
        closeAt: true,
        course: {
          select: { isPublic: true, targetGrade: true, classGroupId: true },
        },
      },
    });

    if (!quiz) {
      return NextResponse.json({ error: "Không tìm thấy đề luyện tập." }, { status: 404 });
    }

    if (!canUserAccessQuiz(user, quiz)) {
      return NextResponse.json(
        { error: "Bạn không có quyền nộp tệp cho đề luyện tập này." },
        { status: 403 }
      );
    }

    if (user.role !== "TEACHER") {
      const now = new Date();
      if (quiz.openAt && now < quiz.openAt) {
        return NextResponse.json(
          { error: "Đề luyện tập này chưa đến giờ mở nộp bài." },
          { status: 403 }
        );
      }
      if (quiz.closeAt && now > quiz.closeAt) {
        return NextResponse.json(
          { error: "Đề luyện tập này đã hết hạn nộp bài." },
          { status: 403 }
        );
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!fileSpec.matchesMagic(buffer)) {
      return NextResponse.json(
        { error: "Nội dung tệp không hợp lệ hoặc bị hỏng so với định dạng cho phép." },
        { status: 400 }
      );
    }

    // Xây dựng cấu trúc thư mục 3 cấp: Khối => Mã lớp => Tên đề (mỗi đề 1 folder riêng)
    const gradeVal = user.classGroup?.gradeLevel || quiz.targetGrade || "";
    const gradeFolder = gradeVal ? `Khối ${gradeVal}` : "Chưa phân khối";

    const classFolder = sanitizeFolderName(
      user.classGroup?.classCode || user.classGroup?.name || "Chưa phân lớp",
      "Chưa phân lớp"
    );

    const examFolder = sanitizeFolderName(quiz.title, `Đề-${quizId.slice(0, 6)}`);

    const timeTag = new Date()
      .toISOString()
      .replace(/[-:T]/g, "")
      .slice(0, 12);
    const safeStudentName = sanitizeFolderName(user.fullName, user.username);
    const safeQuestionLabel = sanitizeFolderName(questionLabel, "1");
    const fileName = `${safeStudentName} - Câu ${safeQuestionLabel} - ${timeTag}${ext}`;

    const base64Data = buffer.toString("base64");

    let gasRes: Response;
    try {
      gasRes = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret: webhookSecret,
          folderPath: [gradeFolder, classFolder, examFolder],
          fileName,
          mimeType: fileSpec.mime,
          base64Data,
        }),
        redirect: "follow",
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
    } catch (fetchErr) {
      if (
        fetchErr instanceof Error &&
        (fetchErr.name === "TimeoutError" || fetchErr.name === "AbortError")
      ) {
        return NextResponse.json(
          { error: "Kết nối Google Drive quá thời gian chờ. Vui lòng thử lại." },
          { status: 504 }
        );
      }
      throw fetchErr;
    }

    if (!gasRes.ok) {
      return NextResponse.json(
        { error: "Dịch vụ lưu trữ Google Drive tạm thời không phản hồi hợp lệ." },
        { status: 502 }
      );
    }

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
    console.error("[submissions/upload] Unexpected error:", err);
    return NextResponse.json(
      { error: "Lỗi khi đẩy bài làm lên Google Drive. Vui lòng thử lại." },
      { status: 500 }
    );
  }
}
