import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { z } from "zod";
import { getActiveApiUser } from "@/lib/auth-guard";
import {
  coerceGeminiText,
  extractJsonFromGeminiText,
  GeminiApiError,
  generateWithGeminiFallback,
  getGeminiErrorHttpStatus,
  normalizeGeminiOptionLetter,
} from "@/lib/gemini";
import {
  parseMultiExamsLocal,
  splitGluedSectionQuestions,
} from "@/lib/question-parser";

export const maxDuration = 60;

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

const coerceString = z.preprocess((v) => coerceGeminiText(v, false), z.string());
const coerceTrimmedString = z.preprocess((v) => coerceGeminiText(v, true), z.string());
const coerceCorrectOption = z.preprocess(
  (v) => normalizeGeminiOptionLetter(v),
  z.enum(["A", "B", "C", "D", ""])
);

const aiQuestionSchema = z
  .object({
    sectionTitle: z.preprocess(
      (v) => coerceGeminiText(v, true).slice(0, 240),
      z.string().max(240)
    ),
    sectionPassage: coerceString,
    questionType: z.preprocess((v) => {
      if (typeof v === "string") {
        const up = v.trim().toUpperCase();
        if (up === "MCQ" || up === "ESSAY") return up;
      }
      return undefined;
    }, z.enum(["MCQ", "ESSAY"]).optional()),
    maxScore: z.preprocess((v) => {
      if (v == null || v === "" || typeof v === "boolean") return 1;
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.min(10, Math.max(0.25, n)) : 1;
    }, z.number()),
    contentMarkdown: coerceTrimmedString.pipe(z.string().min(1)),
    optionA: coerceString,
    optionB: coerceString,
    optionC: coerceString,
    optionD: coerceString,
    correctOption: coerceCorrectOption,
    explanationMarkdown: coerceString,
  })
  .transform((q) => {
    const hasOptions = Boolean(q.optionA.trim() && q.optionB.trim());
    const questionType = q.questionType ?? (hasOptions ? "MCQ" : "ESSAY");
    return {
      ...q,
      questionType,
      correctOption: questionType === "MCQ" ? q.correctOption : ("" as const),
    };
  });

const aiExamSchema = z.object({
  title: z.preprocess((v) => {
    const text = coerceGeminiText(v, true).slice(0, 200);
    return text.length >= 2 ? text : "Đề luyện tập mới";
  }, z.string().min(2).max(200)),
  description: z.preprocess(
    (v) => coerceGeminiText(v, true).slice(0, 1000),
    z.string().max(1000)
  ),
  examType: z.preprocess((v) => {
    if (typeof v === "string") {
      const up = v.trim().toUpperCase();
      if (up === "MCQ" || up === "ESSAY" || up === "MIXED") return up;
    }
    return "MIXED";
  }, z.enum(["MCQ", "ESSAY", "MIXED"])),
  durationMinutes: z.preprocess((v) => {
    if (v == null || v === "" || typeof v === "boolean") return 45;
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(180, Math.max(5, n)) : 45;
  }, z.number().int()),
  passageMarkdown: coerceString,
  questions: z.array(aiQuestionSchema).min(1),
});

const aiResponseSchema = z.object({
  exams: z.array(aiExamSchema).min(1),
});

const SYSTEM_PROMPT = `Bạn là chuyên gia số hóa đề thi Ngữ văn và Trắc nghiệm tại Việt Nam.
Nhiệm vụ: Đọc kỹ tài liệu đính kèm (có thể là 1 đề hoặc nhiều đề như Đề 7, Đề 8...; có thể gồm PHẦN I. ĐỌC HIỂU + PHẦN II. VIẾT / LÀM VĂN, hoặc Trắc nghiệm A-D, hoặc Kết hợp) và trả về JSON chuẩn theo cấu trúc:

{
  "exams": [
    {
      "title": "Tên đề ngắn gọn, rõ ràng",
      "description": "Mô tả ngắn 1 câu về yêu cầu của đề",
      "examType": "ESSAY" | "MCQ" | "MIXED",
      "durationMinutes": 45,
      "passageMarkdown": "Ngữ liệu đọc hiểu chung (để trống nếu đã đặt ngữ liệu vào từng sectionPassage bên dưới)",
      "questions": [
        {
          "sectionTitle": "VD: PHẦN I. ĐỌC HIỂU (6.0 điểm) hoặc PHẦN II. VIẾT (4.0 điểm); để trống nếu đề chỉ có 1 phần",
          "sectionPassage": "Ngữ liệu riêng của phần đó (giữ nguyên xuống dòng từng câu thơ bằng \\n); để trống nếu phần đó không có ngữ liệu chung",
          "questionType": "ESSAY" | "MCQ",
          "maxScore": 1,
          "contentMarkdown": "Nội dung câu hỏi (giữ nguyên xuống dòng từng câu thơ bằng \\n và ý nhỏ a), b) nếu có)",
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

QUY TẮC BẮT BUỘC:
1. TUYỆT ĐỐI KHÔNG gộp "PHẦN II. VIẾT" / "II. LÀM VĂN" vào câu hỏi cuối của "PHẦN I. ĐỌC HIỂU". Nếu Phần II là 1 yêu cầu viết bài không ghi số "Câu 1:", PHẢI tách thành 1 câu ESSAY riêng với sectionTitle = "PHẦN II. VIẾT (...)" và maxScore đúng điểm của phần đó (VD: 4).
2. Giữ nguyên dấu xuống dòng (\\n) cho từng câu thơ trong cả ngữ liệu và đề bài.
3. Không lặp cùng một ngữ liệu ở cả passageMarkdown lẫn sectionPassage.
4. Nếu cuối tài liệu có "HƯỚNG DẪN CHẤM / ĐÁP ÁN", chỉ dùng để điền vào explanationMarkdown / correctOption, KHÔNG tạo thành câu hỏi trùng lặp.
5. Chỉ trả về JSON hợp lệ.`;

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

  const cleaned = extractJsonFromGeminiText(rawJson);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new Error("AI trả về dữ liệu JSON chưa hoàn chỉnh. Vui lòng bấm phân tích lại.");
  }
  const normalizedRoot = Array.isArray(parsedJson)
    ? { exams: parsedJson }
    : parsedJson &&
        typeof parsedJson === "object" &&
        !("exams" in parsedJson) &&
        "questions" in parsedJson
      ? { exams: [parsedJson] }
      : parsedJson;
  const validated = aiResponseSchema.safeParse(normalizedRoot);
  if (!validated.success) {
    throw new Error("Cấu trúc đề do AI trả về chưa hợp lệ. Vui lòng thử lại.");
  }

  return validated.data.exams.map((exam) => {
    const fixedQuestions = splitGluedSectionQuestions(exam.questions);
    const hasSectionPassage = fixedQuestions.some(
      (q) => q.sectionPassage.trim().length > 0
    );
    const trimmedTop = exam.passageMarkdown.trim();
    const duplicatedTop =
      hasSectionPassage &&
      trimmedTop.length > 0 &&
      fixedQuestions.some((q) => q.sectionPassage.trim() === trimmedTop);

    return {
      ...exam,
      passageMarkdown: duplicatedTop ? "" : exam.passageMarkdown,
      questions: fixedQuestions,
    };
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
            note: "Gemini đang gặp sự cố tạm thời nên hệ thống đã tự động bóc tách trực tiếp bằng bộ đọc nội bộ!",
          });
        }
      }
      throw aiErr;
    }
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: getGeminiErrorHttpStatus(err) }
      );
    }
    const message =
      err instanceof Error ? err.message : "Có lỗi xảy ra khi phân tích đề.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
