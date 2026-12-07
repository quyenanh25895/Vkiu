import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { getActiveApiUser } from "@/lib/auth-guard";
import {
  GeminiApiError,
  generateWithGeminiFallback,
  getGeminiErrorHttpStatus,
} from "@/lib/gemini";

export const maxDuration = 60;

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

const GEMINI_OCR_PROMPT = `Bạn là trợ lý chuyển đổi đề thi trắc nghiệm tiếng Việt sang định dạng văn bản chuẩn.
Hãy đọc toàn bộ câu hỏi trắc nghiệm trong tài liệu/ảnh đính kèm và xuất ra DUY NHẤT theo đúng mẫu sau (không thêm lời mở đầu hay giải thích thừa):

Câu 1: <Nội dung câu hỏi>
A. <Đáp án A>
B. <Đáp án B>
C. <Đáp án C>
D. <Đáp án D>
Đáp án: <Chỉ ghi 1 chữ cái A, B, C hoặc D; nếu đề có đánh dấu đáp án đúng hoặc bạn chắc chắn đáp án đúng thì ghi vào>
Lời giải: <Giải thích ngắn gọn nếu có trong tài liệu, không có thì bỏ qua dòng này>

Lưu ý:
- Giữ nguyên chính tả tiếng Việt và trích dẫn thơ/văn.
- Mỗi câu hỏi cách nhau 1 dòng trống.`;

async function extractWithGemini(
  buffer: Buffer,
  mimeType: string,
  apiKey: string
): Promise<string> {
  return generateWithGeminiFallback({
    apiKey,
    temperature: 0.1,
    parts: [
      { text: GEMINI_OCR_PROMPT },
      {
        inline_data: {
          mime_type: mimeType,
          data: buffer.toString("base64"),
        },
      },
    ],
  });
}

export async function POST(req: Request) {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Vui lòng chọn một tệp tin." }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Tệp tin vượt quá giới hạn 15 MB." },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    const mimeType = file.type || "";
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();

    // 1. File Text / Markdown
    if (fileName.endsWith(".txt") || fileName.endsWith(".md") || mimeType.startsWith("text/")) {
      const text = buffer.toString("utf-8").trim();
      return NextResponse.json({ text, source: "text" });
    }

    // 2. File Word (.docx)
    if (
      fileName.endsWith(".docx") ||
      mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || "").trim();
      if (!text) {
        return NextResponse.json(
          { error: "File Word không có nội dung văn bản để đọc." },
          { status: 400 }
        );
      }
      return NextResponse.json({ text, source: "docx" });
    }

    if (fileName.endsWith(".doc")) {
      return NextResponse.json(
        {
          error:
            "Định dạng Word cũ (.doc) chưa hỗ trợ trực tiếp. Vui lòng lưu lại dưới dạng .docx hoặc .pdf rồi tải lên.",
        },
        { status: 400 }
      );
    }

    // 3. File PDF
    if (fileName.endsWith(".pdf") || mimeType === "application/pdf") {
      try {
        const pdfResult = await extractText(new Uint8Array(arrayBuffer), {
          mergePages: true,
        });
        const extracted = Array.isArray(pdfResult.text)
          ? pdfResult.text.join("\n").trim()
          : String(pdfResult.text || "").trim();

        if (extracted.length >= 30) {
          return NextResponse.json({ text: extracted, source: "pdf-text" });
        }
      } catch {
        // Fallback sang Gemini nếu PDF scan hoặc không đọc được text
      }

      if (geminiApiKey) {
        const text = await extractWithGemini(buffer, "application/pdf", geminiApiKey);
        return NextResponse.json({ text, source: "pdf-gemini-ocr" });
      }

      return NextResponse.json(
        {
          error:
            "File PDF này là dạng ảnh scan (không có lớp chữ). Để AI tự đọc ảnh/PDF scan, hãy thêm GEMINI_API_KEY miễn phí (lấy tại aistudio.google.com/apikey) vào file .env.",
        },
        { status: 422 }
      );
    }

    // 4. File Ảnh chụp đề (.jpg, .png, .webp)
    if (
      mimeType.startsWith("image/") ||
      /\.(png|jpe?g|webp)$/i.test(fileName)
    ) {
      if (!geminiApiKey) {
        return NextResponse.json(
          {
            error:
              "Để đọc câu hỏi từ ảnh chụp đề thi, hãy thêm GEMINI_API_KEY miễn phí (lấy tại aistudio.google.com/apikey) vào file .env rồi khởi động lại server.",
          },
          { status: 422 }
        );
      }

      const safeMime = mimeType.startsWith("image/")
        ? mimeType
        : fileName.endsWith(".png")
        ? "image/png"
        : fileName.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";

      const text = await extractWithGemini(buffer, safeMime, geminiApiKey);
      return NextResponse.json({ text, source: "image-gemini-ocr" });
    }

    return NextResponse.json(
      {
        error:
          "Định dạng tệp chưa được hỗ trợ. Vui lòng chọn file .docx, .pdf, .txt hoặc ảnh (.jpg, .png, .webp).",
      },
      { status: 400 }
    );
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: getGeminiErrorHttpStatus(err) }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Có lỗi xảy ra khi trích xuất câu hỏi từ tệp tin.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
