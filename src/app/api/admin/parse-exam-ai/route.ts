import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { z } from "zod";
import { getActiveApiUser } from "@/lib/auth-guard";
import { generateWithGeminiFallback } from "@/lib/gemini";
import { parseMultiExamsLocal } from "@/lib/question-parser";

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

const aiQuestionSchema = z.object({
  questionType: z.enum(["MCQ", "ESSAY"]),
  maxScore: z.number().min(0.25).max(10).default(1),
  contentMarkdown: z.string().min(1),
  optionA: z.string().default(""),
  optionB: z.string().default(""),
  optionC: z.string().default(""),
  optionD: z.string().default(""),
  correctOption: z.enum(["A", "B", "C", "D", ""]).default(""),
  explanationMarkdown: z.string().default(""),
});

const aiExamSchema = z.object({
  title: z.string().min(1),
  description: z.string().default(""),
  examType: z.enum(["MCQ", "ESSAY", "MIXED"]).default("MIXED"),
  durationMinutes: z.number().int().min(5).max(180).default(45),
  passageMarkdown: z.string().default(""),
  questions: z.array(aiQuestionSchema).min(1),
});

const aiResponseSchema = z.object({
  exams: z.array(aiExamSchema).min(1),
});

const SYSTEM_PROMPT = `Bạn là chuyên gia số hóa đề thi Ngữ văn và Trắc nghiệm tại Việt Nam.
Nhiệm vụ: Đọc kỹ tài liệu đính kèm (có thể là 1 đề hoặc nhiều đề như Đề 7, Đề 8...; có thể gồm Đọc hiểu Tự luận, Trắc nghiệm A-D, hoặc Kết hợp cả hai) và trả về JSON chuẩn theo cấu trúc:

{
  "exams": [
    {
      "title": "Tên đề ngắn gọn, rõ ràng",
      "description": "Mô tả ngắn 1 câu về yêu cầu của đề",
      "examType": "ESSAY" | "MCQ" | "MIXED",
      "durationMinutes": 45,
      "passageMarkdown": "Toàn bộ ngữ liệu đọc hiểu (bài thơ/trích đoạn văn bản) giữ nguyên xuống dòng bằng Markdown.",
      "questions": [
        {
          "questionType": "ESSAY" | "MCQ",
          "maxScore": 1,
          "contentMarkdown": "Nội dung câu hỏi (giữ nguyên ý nhỏ a), b) nếu có)",
          "optionA": "",
          "optionB": "",
          "optionC": "",
          "optionD": "",
          "correctOption": "",
          "explanationMarkdown": "Gợi ý đáp án / Hướng dẫn chấm ngắn gọn"
        }
      ]
    }
  ]
}
Chỉ trả về JSON hợp lệ.`;

async function callGeminiStructured(
  parts: Array<Record<string, unknown>>,
  apiKey: string
) {
  const rawJson = await generateWithGeminiFallback({
    apiKey,
    parts,
    responseMimeType: "application/json",
    temperature: 0.15,
  });

  const cleaned = rawJson.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  const parsedJson = JSON.parse(cleaned);
  const validated = aiResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error("Cấu trúc đề do AI trả về chưa hợp lệ.");
  }

  return validated.data.exams;
}

export async function POST(req: Request) {
  const user = await getActiveApiUser();
  if (!user || user.role !== "TEACHER") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const rawTextInput = String(formData.get("rawText") || "").trim();
    const mode = String(formData.get("mode") || "local"); // "local" | "ai"

    let extractedText = rawTextInput;
    let fallbackTitle = "Đề luyện tập mới";
    let binaryPartForAi: Record<string, unknown> | null = null;

    if (file && file.size > 0) {
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "Tệp tin vượt quá giới hạn 15 MB." },
          { status: 400 }
        );
      }

      fallbackTitle = file.name.replace(/\.[^.]+$/, "");
      const fileName = file.name.toLowerCase();
      const mimeType = file.type || "";
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (
        fileName.endsWith(".docx") ||
        mimeType ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const result = await mammoth.extractRawText({ buffer });
        extractedText = (result.value || "").trim();
      } else if (fileName.endsWith(".txt") || fileName.endsWith(".md")) {
        extractedText = buffer.toString("utf-8").trim();
      } else if (fileName.endsWith(".pdf") || mimeType === "application/pdf") {
        try {
          const pdfResult = await extractText(new Uint8Array(arrayBuffer), {
            mergePages: true,
          });
          extractedText = Array.isArray(pdfResult.text)
            ? pdfResult.text.join("\n").trim()
            : String(pdfResult.text || "").trim();
        } catch {
          extractedText = "";
        }
        if (extractedText.length < 40) {
          binaryPartForAi = {
            inline_data: {
              mime_type: "application/pdf",
              data: buffer.toString("base64"),
            },
          };
        }
      } else if (
        mimeType.startsWith("image/") ||
        /\.(png|jpe?g|webp)$/i.test(fileName)
      ) {
        const safeMime = mimeType.startsWith("image/")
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
          { error: "Định dạng hỗ trợ: Word (.docx), PDF (.pdf), Ảnh (.jpg/.png/.webp), .txt" },
          { status: 400 }
        );
      }
    }

    if (!extractedText && !binaryPartForAi) {
      return NextResponse.json(
        { error: "Không đọc được nội dung văn bản từ tệp tin này." },
        { status: 400 }
      );
    }

    // 1. Chế độ Bóc tách trực tiếp trên máy (0đ, siêu nhanh, không cần AI)
    if (mode === "local" && extractedText) {
      const localExams = parseMultiExamsLocal(extractedText, fallbackTitle);
      if (localExams.length > 0) {
        return NextResponse.json({
          exams: localExams,
          engine: "local",
        });
      }
      return NextResponse.json(
        {
          error:
            'Bộ đọc trực tiếp không tìm thấy dòng bắt đầu bằng "Câu 1." / "Câu 1:". Bạn có thể chuyển sang chế độ "Dùng AI Gemini" để đọc bố cục tự do.',
        },
        { status: 422 }
      );
    }

    // 2. Chế độ Dùng AI Gemini (cho ảnh chụp, PDF scan, hoặc khi giáo viên chủ động chọn AI)
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiApiKey) {
      if (extractedText) {
        const localExams = parseMultiExamsLocal(extractedText, fallbackTitle);
        if (localExams.length > 0) {
          return NextResponse.json({ exams: localExams, engine: "local-fallback" });
        }
      }
      return NextResponse.json(
        {
          error:
            "File ảnh/PDF scan cần GEMINI_API_KEY trong .env để AI đọc chữ (còn file Word/PDF dạng chữ không cần AI).",
        },
        { status: 422 }
      );
    }

    const parts: Array<Record<string, unknown>> = [{ text: SYSTEM_PROMPT }];
    if (binaryPartForAi) {
      parts.push(binaryPartForAi);
    } else {
      parts.push({ text: `Nội dung tài liệu:\n\n${extractedText}` });
    }

    try {
      const exams = await callGeminiStructured(parts, geminiApiKey);
      return NextResponse.json({ exams, engine: "gemini" });
    } catch (aiErr) {
      // Nếu Gemini bị 503/quá tải nhưng ta đã có văn bản từ Word/PDF/Text → tự fallback sang bộ đọc nội bộ!
      if (extractedText) {
        const localExams = parseMultiExamsLocal(extractedText, fallbackTitle);
        if (localExams.length > 0) {
          return NextResponse.json({
            exams: localExams,
            engine: "local-fallback",
            note: "Gemini đang bận (503) nên hệ thống đã tự động bóc tách trực tiếp bằng bộ đọc nội bộ!",
          });
        }
      }
      throw aiErr;
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Có lỗi xảy ra khi phân tích đề.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
