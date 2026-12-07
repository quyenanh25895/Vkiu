import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import {
  GeminiApiError,
  generateWithGeminiFallback,
  getGeminiErrorHttpStatus,
} from "@/lib/gemini";
import { saveQuizRubric } from "@/lib/ai-grading";

export const maxDuration = 60;

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB
const MAX_RUBRIC_CHARS = 40_000;
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  const { id: quizId } = await params;

  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: quizId },
      select: { id: true },
    });
    if (!quiz) {
      return NextResponse.json({ error: "Không tìm thấy đề luyện tập" }, { status: 404 });
    }

    const formData = await req.formData();
    const rawFile = formData.get("file");
    const file = rawFile instanceof File ? rawFile : null;
    const rawText = String(formData.get("rubricText") ?? "");

    let rubricText = rawText.trim();
    let source = "text";

    if (file && file.size > 0) {
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "File barem vượt quá giới hạn 15 MB." },
          { status: 400 }
        );
      }

      const fileName = file.name.toLowerCase();
      const mimeType = (file.type || "").toLowerCase();
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      let binaryPartForAi: Record<string, unknown> | null = null;

      if (
        fileName.endsWith(".docx") ||
        mimeType ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const res = await mammoth.extractRawText({ buffer });
        rubricText = (res.value || "").trim();
        source = "docx";
        if (!rubricText) {
          return NextResponse.json(
            {
              error:
                "Không trích xuất được chữ từ file Word này (có thể file chỉ chứa ảnh chụp). Hãy xuất sang PDF hoặc tải ảnh chụp trực tiếp để AI đọc.",
            },
            { status: 422 }
          );
        }
      } else if (fileName.endsWith(".txt") || fileName.endsWith(".md")) {
        rubricText = buffer.toString("utf-8").trim();
        source = "txt";
      } else if (fileName.endsWith(".pdf") || mimeType === "application/pdf") {
        try {
          const pdfRes = await extractText(new Uint8Array(arrayBuffer), {
            mergePages: true,
          });
          rubricText = Array.isArray(pdfRes.text)
            ? pdfRes.text.join("\n").trim()
            : String(pdfRes.text || "").trim();
          source = "pdf";
        } catch {
          rubricText = "";
        }

        if (rubricText.length < 40) {
          binaryPartForAi = {
            inline_data: {
              mime_type: "application/pdf",
              data: buffer.toString("base64"),
            },
          };
        }
      } else if (
        ALLOWED_IMAGE_MIMES.has(mimeType) ||
        /\.(png|jpe?g|webp)$/i.test(fileName)
      ) {
        const safeMime = ALLOWED_IMAGE_MIMES.has(mimeType)
          ? mimeType
          : fileName.endsWith(".png")
          ? "image/png"
          : fileName.endsWith(".webp")
          ? "image/webp"
          : "image/jpeg";
        binaryPartForAi = {
          inline_data: {
            mime_type: safeMime,
            data: buffer.toString("base64"),
          },
        };
      } else {
        return NextResponse.json(
          {
            error:
              "Định dạng barem hỗ trợ: Word (.docx), PDF (.pdf), Ảnh (.jpg/.png/.webp), hoặc .txt.",
          },
          { status: 400 }
        );
      }

      if (binaryPartForAi) {
        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey) {
          return NextResponse.json(
            {
              error:
                "File ảnh chụp hoặc PDF scan cần GEMINI_API_KEY trong .env để trích xuất văn bản barem.",
            },
            { status: 422 }
          );
        }

        rubricText = (
          await generateWithGeminiFallback({
            apiKey,
            parts: [
              {
                text: "Hãy đọc chính xác toàn bộ nội dung Hướng dẫn chấm / Barem điểm Ngữ văn trong tệp đính kèm và trình bày lại rõ ràng bằng tiếng Việt có dấu (giữ nguyên tên câu, thang điểm từng ý và biểu điểm chi tiết). Không thêm lời bình bên ngoài.",
              },
              binaryPartForAi,
            ],
            temperature: 0.1,
          })
        ).trim();
        source = "gemini-ocr";
      }

      if (!rubricText) {
        return NextResponse.json(
          {
            error:
              "Không đọc được nội dung văn bản từ file barem đã tải lên (Barem cũ của đề vẫn được giữ nguyên).",
          },
          { status: 422 }
        );
      }
    }

    if (rubricText.length > MAX_RUBRIC_CHARS) {
      rubricText = rubricText.slice(0, MAX_RUBRIC_CHARS);
    }

    await saveQuizRubric(quizId, rubricText);
    revalidatePath(`/quan-tri/de-thi/${quizId}`);

    return NextResponse.json({
      ok: true,
      rubricText,
      source,
    });
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: getGeminiErrorHttpStatus(err) }
      );
    }
    const message =
      err instanceof Error ? err.message : "Không thể xử lý file barem chấm.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
