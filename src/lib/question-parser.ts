/**
 * Bộ phân tích (parser) câu hỏi kết hợp: hỗ trợ cả Trắc nghiệm (MCQ) và Tự luận / Đọc hiểu (ESSAY),
 * đồng thời nhận diện Ngữ liệu đọc hiểu (nếu nằm trước Câu 1:) và thang điểm "(0,5 điểm)".
 */

export interface ParsedQuestion {
  questionType: "MCQ" | "ESSAY";
  maxScore: number;
  contentMarkdown: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: "A" | "B" | "C" | "D" | "";
  explanationMarkdown: string;
}

export interface BulkParseResult {
  passageMarkdown: string;
  questions: ParsedQuestion[];
  errors: string[];
}

export interface LocalParsedExam {
  title: string;
  description: string;
  examType: "MCQ" | "ESSAY" | "MIXED";
  durationMinutes: number;
  passageMarkdown: string;
  questions: ParsedQuestion[];
}

function extractPointValue(text: string): number {
  const match = text.match(/\(?\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ)\s*\)?/i);
  if (!match) return 1;
  const num = Number(match[1].replace(",", "."));
  if (isNaN(num) || num <= 0 || num > 10) return 1;
  return num;
}

export function parseBulkQuestionsText(rawText: string): BulkParseResult {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return { passageMarkdown: "", questions: [], errors: [] };
  }

  // Kiểm tra xem có phần Ngữ liệu đọc hiểu trước "Câu 1" không
  const firstQuestionIdx = normalized.search(/^(?:Câu|Cau)\s*\d+\s*[:.)]/im);
  let passageMarkdown = "";
  let questionsPart = normalized;

  if (firstQuestionIdx > 0) {
    passageMarkdown = normalized
      .slice(0, firstQuestionIdx)
      .replace(/^(?:Ngữ\s*liệu|Ngu\s*lieu)\s*[:.]?\s*/i, "")
      .trim();
    questionsPart = normalized.slice(firstQuestionIdx).trim();
  }

  const blocks = questionsPart
    .split(/(?=^(?:Câu|Cau)\s*\d+\s*[:.)])/gim)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: ParsedQuestion[] = [];
  const errors: string[] = [];

  blocks.forEach((block, index) => {
    const label = `Khối #${index + 1}`;
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);

    const contentLines: string[] = [];
    const options: Record<"A" | "B" | "C" | "D", string[]> = {
      A: [],
      B: [],
      C: [],
      D: [],
    };
    let correctOption: "A" | "B" | "C" | "D" | "" = "";
    const explanationLines: string[] = [];

    let section: "CONTENT" | "A" | "B" | "C" | "D" | "EXPLANATION" = "CONTENT";
    let hasMcqOptions = false;

    for (const line of lines) {
      const ansMatch = line.match(
        /^(?:Đáp\s*án|Dap\s*an|ĐA|DA|Answer)\s*[:.]?\s*([ABCD])\b/i
      );
      if (ansMatch) {
        correctOption = ansMatch[1].toUpperCase() as "A" | "B" | "C" | "D";
        section = "EXPLANATION";
        continue;
      }

      const expMatch = line.match(
        /^(?:Lời\s*giải|Loi\s*giai|Giải\s*thích|Giai\s*thich|Hướng\s*dẫn|Gợi\s*ý|Goi\s*y)\s*[:.]?\s*(.*)$/i
      );
      if (expMatch) {
        section = "EXPLANATION";
        if (expMatch[1]?.trim()) explanationLines.push(expMatch[1].trim());
        continue;
      }

      // Chỉ nhận diện A. B. C. D. (chữ in hoa) là đáp án trắc nghiệm,
      // tránh nhầm với ý nhỏ a) b) của câu hỏi tự luận Ngữ văn!
      const optMatch = line.match(/^([ABCD])\s*[.):]\s*(.+)$/);
      if (optMatch) {
        hasMcqOptions = true;
        const key = optMatch[1] as "A" | "B" | "C" | "D";
        section = key;
        options[key].push(optMatch[2].trim());
        continue;
      }

      if (section === "CONTENT") {
        const cleaned = line.replace(/^(?:Câu|Cau)\s*\d+\s*[:.)]\s*/i, "").trim();
        if (cleaned) contentLines.push(cleaned);
      } else if (section === "EXPLANATION") {
        explanationLines.push(line);
      } else {
        options[section].push(line);
      }
    }

    const contentMarkdown = contentLines.join("\n").trim();
    const maxScore = extractPointValue(contentMarkdown);

    if (!contentMarkdown) {
      errors.push(`${label}: Thiếu nội dung câu hỏi.`);
      return;
    }

    if (hasMcqOptions) {
      const optionA = options.A.join(" ").trim();
      const optionB = options.B.join(" ").trim();
      const optionC = options.C.join(" ").trim();
      const optionD = options.D.join(" ").trim();

      if (!optionA || !optionB || !optionC || !optionD) {
        errors.push(
          `${label} ("${contentMarkdown.slice(0, 40)}..."): Đang là câu trắc nghiệm nhưng thiếu 1 trong 4 đáp án A, B, C, D.`
        );
        return;
      }
      if (!correctOption) {
        errors.push(
          `${label} ("${contentMarkdown.slice(0, 40)}..."): Thiếu dòng "Đáp án: A/B/C/D".`
        );
        return;
      }

      questions.push({
        questionType: "MCQ",
        maxScore,
        contentMarkdown,
        optionA,
        optionB,
        optionC,
        optionD,
        correctOption,
        explanationMarkdown: explanationLines.join("\n").trim(),
      });
    } else {
      // Câu Tự luận / Đọc hiểu
      questions.push({
        questionType: "ESSAY",
        maxScore,
        contentMarkdown,
        optionA: "",
        optionB: "",
        optionC: "",
        optionD: "",
        correctOption: "",
        explanationMarkdown: explanationLines.join("\n").trim(),
      });
    }
  });

  return { passageMarkdown, questions, errors };
}

/**
 * Bộ tách NHIỀU ĐỀ hoàn toàn nội bộ (không cần gọi AI),
 * xử lý chuẩn file Word/PDF dạng:
 *   Đề 7. Đọc bài thơ và trả lời câu hỏi
 *   [Ngữ liệu thơ/văn]
 *   Câu 1. ...
 *   Câu 2. ...
 *   Đề 8. Đọc ngữ liệu sau và trả lời câu hỏi
 *   ...
 */
export function parseMultiExamsLocal(
  rawText: string,
  fallbackTitle = "Đề luyện tập mới"
): LocalParsedExam[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Tách các đoạn bắt đầu bằng "Đề <số>" / "ĐỀ SỐ <số>" ở đầu dòng
  const examHeaderRegex = /^(?:Đề|De|ĐỀ)\s*(?:số|so|luyện\s*tập|kiểm\s*tra)?\s*\d+\s*[:.\-–]?.*$/gim;
  const matches = [...normalized.matchAll(examHeaderRegex)];

  const rawChunks: Array<{ header: string; body: string }> = [];

  if (matches.length > 0) {
    matches.forEach((m, idx) => {
      const start = m.index ?? 0;
      const end = idx + 1 < matches.length ? (matches[idx + 1].index ?? normalized.length) : normalized.length;
      const fullChunk = normalized.slice(start, end).trim();
      const firstNewline = fullChunk.indexOf("\n");
      const header = firstNewline === -1 ? fullChunk : fullChunk.slice(0, firstNewline).trim();
      const body = firstNewline === -1 ? "" : fullChunk.slice(firstNewline + 1).trim();
      rawChunks.push({ header, body });
    });
  } else {
    rawChunks.push({ header: fallbackTitle, body: normalized });
  }

  const exams: LocalParsedExam[] = [];

  for (const chunk of rawChunks) {
    const parsed = parseBulkQuestionsText(chunk.body);
    if (parsed.questions.length === 0) continue;

    const mcqCount = parsed.questions.filter((q) => q.questionType === "MCQ").length;
    const essayCount = parsed.questions.filter((q) => q.questionType === "ESSAY").length;
    const examType: "MCQ" | "ESSAY" | "MIXED" =
      mcqCount > 0 && essayCount > 0 ? "MIXED" : mcqCount > 0 ? "MCQ" : "ESSAY";

    // Nếu câu hỏi chưa ghi sẵn điểm (tất cả đang là mặc định 1), chia đều đẹp hoặc giữ 1đ
    const hasCustomPoints = chunk.body.match(/\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)/i);
    if (!hasCustomPoints && parsed.questions.length > 0) {
      const perQ = Math.round((10 / parsed.questions.length) * 4) / 4; // làm tròn 0.25
      if (perQ >= 0.25) {
        parsed.questions.forEach((q) => {
          q.maxScore = perQ;
        });
      }
    }

    exams.push({
      title: chunk.header.slice(0, 180) || fallbackTitle,
      description:
        examType === "ESSAY"
          ? "Đọc kỹ ngữ liệu và trả lời các câu hỏi tự luận bên dưới."
          : examType === "MIXED"
          ? "Đề kết hợp câu hỏi trắc nghiệm và tự luận đọc hiểu."
          : "Bài tập trắc nghiệm luyện tập.",
      examType,
      durationMinutes: examType === "MCQ" ? 15 : 45,
      passageMarkdown: parsed.passageMarkdown,
      questions: parsed.questions,
    });
  }

  return exams;
}
