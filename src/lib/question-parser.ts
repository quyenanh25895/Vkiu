/**
 * Bộ phân tích (parser) đề thi & câu hỏi Ngữ văn / Trắc nghiệm:
 * - Nhận diện ranh giới từng phần (PHẦN I. ĐỌC HIỂU, PHẦN II. VIẾT / LÀM VĂN, PHẦN ĐỌC HIỂU, I. PHẦN VIẾT, I. ĐỌC HIỂU, II. LÀM VĂN...)
 *   kể cả khi bị dính liền vào cuối câu hỏi trước do trích xuất PDF/Word.
 * - Tuyệt đối không cắt nhầm cụm chữ thường giữa câu văn như "ở phần I. Đọc hiểu, em hãy viết...".
 * - Tự tách riêng phần Viết không có nhãn "Câu X:" thành câu Tự luận (ESSAY) độc lập mang đúng điểm và sectionTitle.
 * - Hỗ trợ cả Trắc nghiệm (MCQ) và Tự luận / Đọc hiểu (ESSAY), thang điểm "(0,5 điểm)" / "Câu 1 (2,0 điểm):".
 * - Bỏ qua phần "--- Hết ---" và tiêu đề độc lập "HƯỚNG DẪN CHẤM" / "ĐÁP ÁN - BIỂU ĐIỂM" đứng sau đề thi
 *   (nhưng vẫn giữ nguyên dòng "Hướng dẫn chấm: <nội dung>" của từng câu hỏi riêng lẻ).
 */

export interface ParsedQuestion {
  sectionTitle: string;
  sectionPassage: string;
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

const SECTION_KEYWORDS_PATTERN =
  "(?:ĐỌC\\s*[-–]?\\s*HIỂU|DOC\\s*[-–]?\\s*HIEU|VIẾT|VIET|LÀM\\s*VĂN|LAM\\s*VAN|TẬP\\s*LÀM\\s*VĂN|TẠO\\s*LẬP\\s*VĂN\\s*BẢN|NGHỊ\\s*LUẬN(?:\\s*(?:XÃ\\s*HỘI|VĂN\\s*HỌC))?|TRẮC\\s*NGHIỆM|TỰ\\s*LUẬN|TIẾNG\\s*VIỆT|VĂN\\s*HỌC)";

const SECTION_KEYWORD_TEST_REGEX = new RegExp(SECTION_KEYWORDS_PATTERN, "iu");

// Chỉ nhận PHẦN / Phần (chữ P viết hoa) ở đầu dòng — không bao giờ nhận chữ thường "phần" trong câu văn xuôi!
const EXPLICIT_PHAN_LINE_REGEX = new RegExp(
  `^(?:PHẦN|Phần|PHAN|Phan)\\s+(?:(?:I{1,3}|IV|V|\\d+|THỨ\\s+(?:NHẤT|HAI|BA)|MỘT|HAI|A|B|C)(?:\\s*[:.\\-–]|\\s+${SECTION_KEYWORDS_PATTERN}|\\s*\\(|\\s*$)|${SECTION_KEYWORDS_PATTERN}(?![\\p{L}\\p{N}]))`,
  "u"
);

// Nhận cả "I. ĐỌC HIỂU", "II. LÀM VĂN", "I. PHẦN ĐỌC HIỂU", "II. PHẦN VIẾT"
const ROMAN_SECTION_LINE_REGEX = new RegExp(
  `^(?:I{1,3}|IV|V)\\s*[.):\\-–]\\s*(?:(?:PHẦN|Phần)\\s+)?${SECTION_KEYWORDS_PATTERN}(?![\\p{L}\\p{N}]).*$`,
  "iu"
);

const LETTER_UPPER_SECTION_LINE_REGEX =
  /^[A-C]\s*[.):\-–]\s*(?:(?:PHẦN|Phần)\s+)?(?:ĐỌC\s*[-–]?\s*HIỂU|VIẾT|LÀM\s*VĂN|TẬP\s*LÀM\s*VĂN|TẠO\s*LẬP\s*VĂN\s*BẢN|NGHỊ\s*LUẬN|TRẮC\s*NGHIỆM|TỰ\s*LUẬN)(?![\p{L}\p{N}]).*$/u;

// Dấu hiệu câu văn xuôi tự luận (không phải tiêu đề phần)
const PROSE_CUE_REGEX =
  /\b(?:em\s+hãy|anh\s*\/?\s*chị\s+hãy|hãy\s+viết|viết\s+(?:một\s+)?(?:đoạn|bài)\s+văn|cảm\s+nhận\s+của\s+em)\b/i;

// 1a. Tách PHẦN IN HOA bị dính cuối dòng trước (VD: "...bản thân? PHẦN II. VIẾT (4.0 điểm)" hoặc "... PHẦN VIẾT (4.0 điểm)")
const INLINE_UPPER_PHAN_BREAK_REGEX = new RegExp(
  `([^\\n])\\s+(PHẦN\\s+(?:(?:I{1,3}|IV|V|\\d+|THỨ\\s+(?:NHẤT|HAI|BA))\\s*[:.\\-–]?\\s*)?${SECTION_KEYWORDS_PATTERN}(?![\\p{L}\\p{N}]))`,
  "gu"
);

// 1b. Tách "Phần ..." (chữ P viết hoa, KHÔNG phải "phần" thường) chỉ khi đứng sau dấu kết câu
const INLINE_TITLE_PHAN_BREAK_REGEX = new RegExp(
  `([.?!…”"')\\]])\\s+(Phần\\s+(?:(?:I{1,3}|IV|V|\\d+)\\s*[:.\\-–]?\\s*)?${SECTION_KEYWORDS_PATTERN}(?![\\p{L}\\p{N}]))`,
  "gu"
);

// 1c. Tách "II. VIẾT" / "II. PHẦN VIẾT" bị dính sau dấu kết câu
const INLINE_ROMAN_BREAK_REGEX = new RegExp(
  `([.?!…”"')\\]])\\s+((?:I{1,3}|IV|V)\\s*[.\\-–:]\\s*(?:(?:PHẦN|Phần)\\s+)?(?:ĐỌC\\s*[-–]?\\s*HIỂU|VIẾT|LÀM\\s*VĂN|TẬP\\s*LÀM\\s*VĂN|TẠO\\s*LẬP\\s*VĂN\\s*BẢN|TRẮC\\s*NGHIỆM|TỰ\\s*LUẬN)(?![\\p{L}\\p{N}]))`,
  "gu"
);

const SECTION_HEADING_TAIL_AFTER_POINTS_REGEX = new RegExp(
  `^((?:(?:PHẦN|Phần|PHAN|Phan)\\s+|(?:I{1,3}|IV|V|[A-C])\\s*[.):\\-–]\\s*)[^\\n]{0,80}\\(\\s*\\d+(?:[.,]\\d+)?\\s*(?:điểm|đ)\\s*\\))\\s+(.+)$`,
  "u"
);

const SECTION_HEADING_TAIL_BY_CUE_REGEX = new RegExp(
  `^((?:(?:PHẦN|Phần)\\s+(?:(?:I{1,3}|IV|V|\\d+)\\s*[.\\-–:]?\\s*)?|(?:I{1,3}|IV|V)\\s*[.\\-–:]\\s*(?:(?:PHẦN|Phần)\\s+)?)${SECTION_KEYWORDS_PATTERN}(?:\\s*[:\\-–])?)\\s+((?:Câu|Cau)\\s*\\d+|Đọc\\s+(?:đoạn|văn|bài|ngữ)|Em\\s+hãy|Hãy\\s+viết|Viết\\s+(?:một\\s+)?(?:đoạn|bài)|Anh\\s*\\/\\s*chị|Anh\\s+chị|Từ\\s+nội\\s+dung)(?![\\p{L}\\p{N}])(.*)$`,
  "iu"
);

const QUESTION_START_REGEX =
  /^(?:Câu|Cau)\s*\d+\s*(?:\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)\s*)?[:.)]|^(?:Câu|Cau)\s*\d+\s*\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)/im;

const QUESTION_SPLIT_REGEX =
  /(?=^(?:(?:Câu|Cau)\s*\d+\s*(?:\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)\s*)?[:.)]|(?:Câu|Cau)\s*\d+\s*\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)))/gim;

const QUESTION_PREFIX_STRIP_REGEX =
  /^(?:Câu|Cau)\s*\d+\s*(?:\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)\s*)?[:.)]?\s*/i;

// Chỉ nhận dòng tiêu đề Hướng dẫn chấm / Đáp án ĐỘC LẬP ở cuối đề (không cắt nhầm dòng "Hướng dẫn chấm: Thể thơ tự do." theo từng câu)
const STANDALONE_RUBRIC_HEADER_REGEX =
  /^(?:(?:HƯỚNG\s*DẪN\s*CHẤM|ĐÁP\s*ÁN\s*(?:VÀ|&|\-|–)\s*(?:HƯỚNG\s*DẪN\s*CHẤM|BIỂU\s*ĐIỂM)|BIỂU\s*ĐIỂM(?:\s*CHẤM)?|GỢI\s*Ý\s*CHẤM\s*ĐIỂM)(?:\s*[:.\-–]?\s*$|\s*\([^)]*\)\s*$|\s+(?:ĐỀ|MÔN|NGỮ\s*VĂN|TRẮC\s*NGHIỆM|TỰ\s*LUẬN).*$)|ĐÁP\s*ÁN\s*[-–]\s*BIỂU\s*ĐIỂM.*$)$/i;

const END_OF_EXAM_LINE_REGEX = /^[-–—*\s]*HẾT[-–—*\s.!]*$/i;

const PREAMBLE_META_LINE_REGEX =
  /^(?:PHÒNG\s+GD|SỞ\s+GD|TRƯỜNG\s+|UBND\s+|KỲ\s+THI|KIỂM\s+TRA|ĐỀ\s+KIỂM\s+TRA|ĐỀ\s+THI|MÔN\s*[:.]|NĂM\s+HỌC|THỜI\s+GIAN\s+LÀM\s+BÀI|HỌ\s+VÀ\s+TÊN|LỚP\s*[:.]|MÃ\s+ĐỀ|ĐỀ\s+CHÍNH\s+THỨC)/i;

// Các danh từ đi sau chữ "điểm" trong văn xuôi Ngữ văn (VD: "2 điểm tương đồng", "3 điểm nổi bật") không phải thang điểm
const PROSE_POINT_NOUNS_REGEX =
  /^\s*(?:tương\s*đồng|khác\s*biệt|nổi\s*bật|tựa|nhấn|sáng|yếu|mạnh|chung|riêng|tốt|xấu|mới|độc\s*đáo|giống|khác|chính|quan\s*trọng|đáng\s*chú\s*ý|cần\s*lưu\s*ý)\b/i;

function extractPointValue(
  text: string,
  fallback = 1,
  options: { allowPlain?: boolean } = {}
): number {
  // 1. Luôn ưu tiên thang điểm trong ngoặc đơn: (0,5 điểm), (4.0 điểm), (2đ)
  const parenMatch = text.match(/\(\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ)\s*\)/i);
  if (parenMatch) {
    const num = Number(parenMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num > 0 && num <= 10) return num;
  }

  // 2. Chỉ cho phép đọc số điểm không ngoặc trên dòng tiêu đề phần / dòng đầu "Câu X:" và tránh danh từ văn xuôi
  if (options.allowPlain) {
    const plainRegex = /(?:^|[:.\-–\s])(\d+(?:[.,]\d+)?)\s*(?:điểm|đ)(?![\p{L}\p{N}])/giu;
    for (const match of text.matchAll(plainRegex)) {
      const endIdx = (match.index ?? 0) + match[0].length;
      const trailing = text.slice(endIdx);
      if (PROSE_POINT_NOUNS_REGEX.test(trailing)) continue;
      const num = Number(match[1].replace(",", "."));
      if (Number.isFinite(num) && num > 0 && num <= 10) return num;
    }
  }

  return fallback;
}

function isSectionHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120) return false;
  // Câu hỏi kết thúc bằng dấu ? hoặc chứa động từ ra đề tự luận không phải tiêu đề phần
  if (trimmed.endsWith("?")) return false;
  if (PROSE_CUE_REGEX.test(trimmed)) return false;

  // Chặn câu văn xuôi dài có dấu phẩy kiểu "Phần I. Đọc hiểu, học sinh cần lưu ý..."
  const commaIdx = trimmed.indexOf(",");
  if (commaIdx !== -1) {
    // Cho phép dấu phẩy thập phân trong "(4,0 điểm)" nhưng chặn dấu phẩy câu văn có khoảng trắng sau nó
    if (/,\s+\S/.test(trimmed)) return false;
  }

  if (ROMAN_SECTION_LINE_REGEX.test(trimmed)) return true;
  if (LETTER_UPPER_SECTION_LINE_REGEX.test(trimmed) && trimmed.length <= 80) {
    return true;
  }
  if (EXPLICIT_PHAN_LINE_REGEX.test(trimmed)) {
    const hasSectionKeyword = SECTION_KEYWORD_TEST_REGEX.test(trimmed);
    const hasPointMarker = /\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)/i.test(trimmed);
    const isAllCapsPrefix = /^PHẦN\b/.test(trimmed);
    if (hasSectionKeyword || hasPointMarker || isAllCapsPrefix || trimmed.length <= 55) {
      return true;
    }
  }
  return false;
}

/**
 * Chuẩn hóa văn bản trước khi tách phần:
 * - Tách các tiêu đề "PHẦN II. VIẾT (4.0 điểm)" bị dính cuối dòng trước thành dòng riêng.
 * - Tách phần đề bài bị dính ngay sau "(4.0 điểm)" hoặc sau tên phần xuống dòng mới.
 */
export function normalizeExamSectionsText(rawText: string): string {
  let text = rawText.replace(/\r\n/g, "\n").replace(/\u00A0/g, " ");

  // 1. Tách tiêu đề PHẦN / II. VIẾT bị dính vào cuối dòng trước (tuyệt đối không cắt "phần" viết thường giữa câu và không tách rời "II." khỏi "PHẦN VIẾT")
  text = text.replace(
    INLINE_UPPER_PHAN_BREAK_REGEX,
    (fullMatch, prevChar: string, phanPart: string, offset: number, source: string) => {
      const lineStart = source.lastIndexOf("\n", offset) + 1;
      const beforeOnLine = source.slice(lineStart, offset + prevChar.length).trim();
      if (/^(?:I{1,3}|IV|V|[A-C])\s*[.):\-–]?$/.test(beforeOnLine)) {
        return fullMatch;
      }
      return `${prevChar}\n${phanPart}`;
    }
  );
  text = text.replace(INLINE_TITLE_PHAN_BREAK_REGEX, "$1\n$2");
  text = text.replace(INLINE_ROMAN_BREAK_REGEX, "$1\n$2");

  // 2. Nếu dòng tiêu đề phần có nội dung đề bài dính ngay sau "(4.0 điểm)" hoặc tên phần -> tách xuống dòng mới
  const rawLines = text.split("\n");
  const normalizedLines: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      normalizedLines.push("");
      continue;
    }

    const tailPointsMatch = trimmed.match(SECTION_HEADING_TAIL_AFTER_POINTS_REGEX);
    if (tailPointsMatch && isSectionHeaderLine(tailPointsMatch[1])) {
      normalizedLines.push(tailPointsMatch[1].trim());
      normalizedLines.push(tailPointsMatch[2].trim());
      continue;
    }

    const tailCueMatch = trimmed.match(SECTION_HEADING_TAIL_BY_CUE_REGEX);
    if (tailCueMatch && isSectionHeaderLine(tailCueMatch[1])) {
      normalizedLines.push(tailCueMatch[1].replace(/[:\-–]\s*$/, "").trim());
      normalizedLines.push(`${tailCueMatch[2]}${tailCueMatch[3]}`.trim());
      continue;
    }

    normalizedLines.push(rawLine);
  }

  return normalizedLines.join("\n").trim();
}

function stripTrailingEndMarkers(text: string): string {
  const lines = text.split("\n");
  while (lines.length > 0) {
    const last = lines[lines.length - 1].trim();
    if (!last || END_OF_EXAM_LINE_REGEX.test(last)) {
      lines.pop();
    } else {
      break;
    }
  }
  return lines.join("\n").trim();
}

function stripLeadingPreambleMeta(text: string): string {
  const lines = text.split("\n");
  let start = 0;
  while (start < lines.length) {
    const t = lines[start].trim();
    if (!t || PREAMBLE_META_LINE_REGEX.test(t) || /^[-–—_=\s]{3,}$/.test(t)) {
      start += 1;
    } else {
      break;
    }
  }
  return lines.slice(start).join("\n").trim();
}

/**
 * Cắt bỏ phần tiêu đề độc lập "HƯỚNG DẪN CHẤM / ĐÁP ÁN - BIỂU ĐIỂM" đứng sau đề thi (nếu có)
 * để tránh sinh trùng câu hỏi từ bảng đáp án, mà không làm mất dòng "Hướng dẫn chấm: <lời giải>" của từng câu.
 */
function cutOffTrailingRubric(text: string): string {
  const lines = text.split("\n");
  let sawQuestionOrSection = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (QUESTION_START_REGEX.test(trimmed) || isSectionHeaderLine(trimmed)) {
      sawQuestionOrSection = true;
      continue;
    }
    if (sawQuestionOrSection && STANDALONE_RUBRIC_HEADER_REGEX.test(trimmed)) {
      return stripTrailingEndMarkers(lines.slice(0, i).join("\n"));
    }
  }
  return stripTrailingEndMarkers(text);
}

interface SplitSectionsResult {
  preamblePassage: string;
  segments: Array<{ title: string; body: string }>;
}

function splitIntoSections(normalizedText: string): SplitSectionsResult {
  const lines = normalizedText.split("\n");
  const headerIndices: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (isSectionHeaderLine(lines[i])) {
      headerIndices.push(i);
    }
  }

  if (headerIndices.length === 0) {
    return {
      preamblePassage: "",
      segments: [{ title: "", body: normalizedText.trim() }],
    };
  }

  const segments: Array<{ title: string; body: string }> = [];
  let preamblePassage = "";

  // Nội dung trước tiêu đề phần đầu tiên:
  // - Nếu có "Câu X:" thì giữ thành segment đầu;
  // - Nếu là ngữ liệu chung đứng trước "I. TRẮC NGHIỆM / II. TỰ LUẬN" thì giữ làm preamblePassage (không vứt bỏ!)
  const beforeFirst = lines.slice(0, headerIndices[0]).join("\n").trim();
  if (beforeFirst) {
    if (QUESTION_START_REGEX.test(beforeFirst)) {
      segments.push({ title: "", body: beforeFirst });
    } else {
      const cleanedPreamble = stripLeadingPreambleMeta(beforeFirst)
        .replace(/^(?:Ngữ\s*liệu|Ngu\s*lieu)\s*[:.]?\s*/i, "")
        .trim();
      if (cleanedPreamble) {
        preamblePassage = cleanedPreamble;
      }
    }
  }

  for (let idx = 0; idx < headerIndices.length; idx++) {
    const lineIdx = headerIndices[idx];
    const nextLineIdx =
      idx + 1 < headerIndices.length ? headerIndices[idx + 1] : lines.length;
    const title = lines[lineIdx].trim();
    const body = stripTrailingEndMarkers(
      lines.slice(lineIdx + 1, nextLineIdx).join("\n")
    );
    segments.push({ title, body });
  }

  return {
    preamblePassage,
    segments: segments.filter((s) => s.title || s.body),
  };
}

function parseQuestionsWithinSection(
  sectionTitle: string,
  sectionBody: string,
  errors: string[],
  globalBlockOffset: number
): { sectionPassage: string; questions: ParsedQuestion[] } {
  const cleanedBody = stripTrailingEndMarkers(sectionBody);
  if (!cleanedBody) {
    return { sectionPassage: "", questions: [] };
  }

  const firstQuestionIdx = cleanedBody.search(QUESTION_START_REGEX);

  // Trường hợp đặc thù Ngữ văn: PHẦN II. VIẾT (4.0 điểm) không có chữ "Câu 1:" mà đi thẳng vào yêu cầu viết bài!
  if (firstQuestionIdx === -1) {
    if (!sectionTitle) {
      return { sectionPassage: cleanedBody, questions: [] };
    }
    const cleanPrompt = cleanedBody
      .replace(/^(?:Đề\s*bài|Yêu\s*cầu)\s*[:.]?\s*/i, "")
      .trim();
    if (cleanPrompt.length < 10) {
      return { sectionPassage: "", questions: [] };
    }
    // Ưu tiên điểm trên tiêu đề Phần (VD: "PHẦN II. VIẾT (4.0 điểm)") trước, sau đó mới tìm điểm trong ngoặc ở đề bài
    const titleScore = extractPointValue(sectionTitle, -1, { allowPlain: true });
    const bodyScore = extractPointValue(cleanPrompt, -1, { allowPlain: false });
    const maxScore = titleScore > 0 ? titleScore : bodyScore > 0 ? bodyScore : 1;

    return {
      sectionPassage: "",
      questions: [
        {
          sectionTitle,
          sectionPassage: "",
          questionType: "ESSAY",
          maxScore,
          contentMarkdown: cleanPrompt,
          optionA: "",
          optionB: "",
          optionC: "",
          optionD: "",
          correctOption: "",
          explanationMarkdown: "",
        },
      ],
    };
  }

  let sectionPassage = "";
  let questionsPart = cleanedBody;

  if (firstQuestionIdx > 0) {
    const rawPassage = cleanedBody
      .slice(0, firstQuestionIdx)
      .replace(/^(?:Ngữ\s*liệu|Ngu\s*lieu)\s*[:.]?\s*/i, "")
      .trim();
    sectionPassage = sectionTitle ? rawPassage : stripLeadingPreambleMeta(rawPassage);
    questionsPart = cleanedBody.slice(firstQuestionIdx).trim();
  }

  const blocks = questionsPart
    .split(QUESTION_SPLIT_REGEX)
    .map((b) => stripTrailingEndMarkers(b))
    .filter(Boolean);

  const questions: ParsedQuestion[] = [];

  blocks.forEach((block, index) => {
    const label = `Khối #${globalBlockOffset + index + 1}`;
    const rawLines = block.split("\n");
    const firstNonEmptyLine = rawLines.find((l) => l.trim().length > 0)?.trim() ?? "";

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
    let strippedFirstHeader = false;

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) {
        if (section === "CONTENT" && contentLines.length > 0) {
          contentLines.push("");
        }
        continue;
      }

      if (END_OF_EXAM_LINE_REGEX.test(line)) continue;

      const ansMatch = line.match(
        /^(?:Đáp\s*án|Dap\s*an|ĐA|DA|Answer)\s*[:.]?\s*([ABCD])\b/i
      );
      if (ansMatch) {
        correctOption = ansMatch[1].toUpperCase() as "A" | "B" | "C" | "D";
        section = "EXPLANATION";
        continue;
      }

      const expMatch = line.match(
        /^(?:Lời\s*giải|Loi\s*giai|Giải\s*thích|Giai\s*thich|Hướng\s*dẫn(?:\s*chấm)?|Gợi\s*ý|Goi\s*y)\s*[:.]\s*(.*)$/i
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
        let cleaned = line;
        if (!strippedFirstHeader) {
          cleaned = line.replace(QUESTION_PREFIX_STRIP_REGEX, "").trim();
          strippedFirstHeader = true;
        }
        if (cleaned) contentLines.push(cleaned);
      } else if (section === "EXPLANATION") {
        explanationLines.push(line);
      } else {
        options[section].push(line);
      }
    }

    while (contentLines.length > 0 && contentLines[contentLines.length - 1] === "") {
      contentLines.pop();
    }

    const contentMarkdown = contentLines.join("\n").trim();
    const firstLineScore = extractPointValue(firstNonEmptyLine, -1, { allowPlain: true });
    const bodyScore = extractPointValue(contentMarkdown, -1, { allowPlain: false });
    const maxScore = firstLineScore > 0 ? firstLineScore : bodyScore > 0 ? bodyScore : 1;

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
        sectionTitle,
        sectionPassage,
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
      questions.push({
        sectionTitle,
        sectionPassage,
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

  return { sectionPassage, questions };
}

export function parseBulkQuestionsText(rawText: string): BulkParseResult {
  const preNormalized = normalizeExamSectionsText(rawText);
  if (!preNormalized) {
    return { passageMarkdown: "", questions: [], errors: [] };
  }

  const normalized = cutOffTrailingRubric(preNormalized);
  const { preamblePassage, segments } = splitIntoSections(normalized);

  const hasMultipleSections =
    segments.length > 1 || (segments.length === 1 && segments[0].title.length > 0);

  const allQuestions: ParsedQuestion[] = [];
  const errors: string[] = [];
  let topPassageMarkdown = preamblePassage;

  for (const seg of segments) {
    const { sectionPassage, questions } = parseQuestionsWithinSection(
      hasMultipleSections ? seg.title : "",
      seg.body,
      errors,
      allQuestions.length
    );

    if (!hasMultipleSections && sectionPassage && !topPassageMarkdown) {
      topPassageMarkdown = sectionPassage;
      questions.forEach((q) => {
        q.sectionPassage = "";
      });
    }

    allQuestions.push(...questions);
  }

  return {
    passageMarkdown: topPassageMarkdown,
    questions: allQuestions,
    errors,
  };
}

/**
 * Hậu xử lý an toàn cho kết quả từ AI Gemini:
 * Nếu AI vẫn lỡ dính "PHẦN II. VIẾT (4.0 điểm) ..." vào cuối nội dung (hoặc cuối optionD) của câu hỏi Phần I,
 * tự động tách thành câu riêng biệt với đúng sectionTitle & điểm số.
 */
export function splitGluedSectionQuestions<
  T extends {
    sectionTitle?: string;
    sectionPassage?: string;
    questionType: "MCQ" | "ESSAY";
    maxScore: number;
    contentMarkdown: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: "A" | "B" | "C" | "D" | "";
    explanationMarkdown: string;
  },
>(questions: T[]): T[] {
  const result: T[] = [];

  for (const q of questions) {
    // 1. Kiểm tra dính tiêu đề phần trong contentMarkdown
    const normalizedContent = normalizeExamSectionsText(q.contentMarkdown);
    const contentLines = normalizedContent.split("\n");
    const splitIdx = contentLines.findIndex(
      (line, idx) => idx > 0 && isSectionHeaderLine(line)
    );

    if (splitIdx !== -1) {
      const beforeText = contentLines.slice(0, splitIdx).join("\n").trim();
      const afterText = contentLines.slice(splitIdx).join("\n").trim();
      const parsedAfter = parseBulkQuestionsText(afterText);

      if (beforeText && parsedAfter.questions.length > 0) {
        const firstAfterTitleScore = extractPointValue(contentLines[splitIdx], -1, {
          allowPlain: true,
        });
        const beforeOwnScore = extractPointValue(beforeText, -1, { allowPlain: false });
        const fixedBeforeScore =
          beforeOwnScore > 0
            ? beforeOwnScore
            : firstAfterTitleScore > 0 && q.maxScore === firstAfterTitleScore
              ? 1
              : q.maxScore;

        result.push({
          ...q,
          contentMarkdown: beforeText,
          maxScore: fixedBeforeScore,
        });

        for (const extra of parsedAfter.questions) {
          result.push({
            ...q,
            sectionTitle: extra.sectionTitle,
            sectionPassage: extra.sectionPassage,
            questionType: extra.questionType,
            maxScore: extra.maxScore,
            contentMarkdown: extra.contentMarkdown,
            optionA: extra.optionA,
            optionB: extra.optionB,
            optionC: extra.optionC,
            optionD: extra.optionD,
            correctOption: extra.correctOption,
            explanationMarkdown: extra.explanationMarkdown,
          });
        }
        continue;
      }
    }

    // 2. Kiểm tra trường hợp câu cuối Phần I là MCQ và AI lỡ dính PHẦN II vào cuối optionD
    if (q.questionType === "MCQ" && q.optionD.trim()) {
      const normalizedOptD = normalizeExamSectionsText(q.optionD);
      const optDLines = normalizedOptD.split("\n");
      const optSplitIdx = optDLines.findIndex(
        (line, idx) => idx > 0 && isSectionHeaderLine(line)
      );
      if (optSplitIdx !== -1) {
        const cleanOptD = optDLines.slice(0, optSplitIdx).join(" ").trim();
        const afterText = optDLines.slice(optSplitIdx).join("\n").trim();
        const parsedAfter = parseBulkQuestionsText(afterText);
        if (cleanOptD && parsedAfter.questions.length > 0) {
          result.push({ ...q, optionD: cleanOptD });
          for (const extra of parsedAfter.questions) {
            result.push({
              ...q,
              sectionTitle: extra.sectionTitle,
              sectionPassage: extra.sectionPassage,
              questionType: extra.questionType,
              maxScore: extra.maxScore,
              contentMarkdown: extra.contentMarkdown,
              optionA: extra.optionA,
              optionB: extra.optionB,
              optionC: extra.optionC,
              optionD: extra.optionD,
              correctOption: extra.correctOption,
              explanationMarkdown: extra.explanationMarkdown,
            });
          }
          continue;
        }
      }
    }

    result.push(q);
  }

  return result;
}

/**
 * Bộ tách NHIỀU ĐỀ hoàn toàn nội bộ (không cần gọi AI),
 * xử lý chuẩn file Word/PDF dạng:
 *   Đề 7. Đọc bài thơ và trả lời câu hỏi
 *   [Ngữ liệu thơ/văn]
 *   Câu 1. ...
 *   PHẦN II. VIẾT (4.0 điểm)
 *   Em hãy viết đoạn văn...
 */
export function parseMultiExamsLocal(
  rawText: string,
  fallbackTitle = "Đề luyện tập mới"
): LocalParsedExam[] {
  const normalized = cutOffTrailingRubric(normalizeExamSectionsText(rawText));
  if (!normalized) return [];

  // Tách các đoạn bắt đầu bằng "Đề <số>" / "ĐỀ SỐ <số>" ở đầu dòng
  const examHeaderRegex =
    /^(?:Đề|De|ĐỀ)\s*(?:số|so|luyện\s*tập|kiểm\s*tra|ôn\s*tập)?\s*\d+\s*[:.\-–]?.*$/gim;
  const matches = [...normalized.matchAll(examHeaderRegex)];

  const rawChunks: Array<{ header: string; body: string }> = [];

  if (matches.length > 0) {
    matches.forEach((m, idx) => {
      const start = m.index ?? 0;
      const end =
        idx + 1 < matches.length
          ? (matches[idx + 1].index ?? normalized.length)
          : normalized.length;
      const fullChunk = normalized.slice(start, end).trim();
      const firstNewline = fullChunk.indexOf("\n");
      const header =
        firstNewline === -1 ? fullChunk : fullChunk.slice(0, firstNewline).trim();
      const body =
        firstNewline === -1 ? "" : fullChunk.slice(firstNewline + 1).trim();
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

    // Nếu không có bất kỳ câu hỏi nào mang điểm riêng (tất cả đang là mặc định 1) và văn bản không ghi thang điểm, chia đều đẹp trên thang 10
    const hasExplicitPoints =
      parsed.questions.some((q) => q.maxScore !== 1) ||
      /\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)/i.test(chunk.body);
    if (!hasExplicitPoints && parsed.questions.length > 0) {
      const perQ = Math.round((10 / parsed.questions.length) * 4) / 4;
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
