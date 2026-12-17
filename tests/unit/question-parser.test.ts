import { describe, expect, it } from "vitest";
import {
  normalizeExamSectionsText,
  parseBulkQuestionsText,
  parseMultiExamsLocal,
  splitGluedSectionQuestions,
} from "@/lib/question-parser";

describe("TC-ADM-04: GDPT 2018 Literature exam parser", () => {
  it("parses multi-section exam with MCQ, Essay points, standalone Writing section, and cuts trailing rubric", () => {
    const raw = `
SỞ GD&ĐT HÀ NỘI
ĐỀ KIỂM TRA NGỮ VĂN 12

PHẦN I. ĐỌC HIỂU (6,0 điểm)
Đọc đoạn thơ sau:
Sóng bắt đầu từ gió
Gió bắt đầu từ đâu?

Câu 1 (0,5 điểm): Xác định thể thơ của đoạn trích.
A. Lục bát
B. Năm chữ
C. Tự do
D. Thất ngôn bát cú
Đáp án: B
Lời giải: Mỗi dòng thơ gồm 5 tiếng.

Câu 2 (1,5 điểm): Chỉ ra 2 điểm tương đồng giữa hình tượng sóng và nhân vật trữ tình.
Hướng dẫn chấm: Nêu được 2 nét tương đồng về trạng thái cảm xúc.

PHẦN II. VIẾT (4,0 điểm)
Em hãy viết một bài văn nghị luận khoảng 600 chữ phân tích vẻ đẹp tâm hồn người phụ nữ trong bài thơ trên.

--- HẾT ---

HƯỚNG DẪN CHẤM
Câu 1: B (0,5 điểm)
`;

    const res = parseBulkQuestionsText(raw);
    expect(res.errors).toEqual([]);
    expect(res.questions).toHaveLength(3);

    // Q1: MCQ
    expect(res.questions[0].sectionTitle).toBe("PHẦN I. ĐỌC HIỂU (6,0 điểm)");
    expect(res.questions[0].sectionPassage).toContain("Sóng bắt đầu từ gió\nGió bắt đầu từ đâu?");
    expect(res.questions[0].questionType).toBe("MCQ");
    expect(res.questions[0].maxScore).toBe(0.5);
    expect(res.questions[0].correctOption).toBe("B");
    expect(res.questions[0].explanationMarkdown).toContain("5 tiếng");

    // Q2: Essay — must parse 1.5 (NOT "2 điểm tương đồng") and keep per-question rubric
    expect(res.questions[1].questionType).toBe("ESSAY");
    expect(res.questions[1].maxScore).toBe(1.5);
    expect(res.questions[1].explanationMarkdown).toContain("2 nét tương đồng");

    // Q3: Standalone writing section without "Câu X:"
    expect(res.questions[2].sectionTitle).toBe("PHẦN II. VIẾT (4,0 điểm)");
    expect(res.questions[2].questionType).toBe("ESSAY");
    expect(res.questions[2].maxScore).toBe(4);
    expect(res.questions[2].contentMarkdown).toContain("600 chữ");
  });

  it("splits glued PHẦN II header without splitting lowercase prose mentions", () => {
    const glued =
      "Câu 4: Em rút ra bài học gì ở phần I. Đọc hiểu, em hãy nêu rõ? PHẦN II. VIẾT (4.0 điểm) Viết đoạn văn nghị luận xã hội.";
    const norm = normalizeExamSectionsText(glued);
    const lines = norm.split("\n");
    expect(lines[0]).toContain("ở phần I. Đọc hiểu, em hãy nêu rõ?");
    expect(lines[1]).toBe("PHẦN II. VIẾT (4.0 điểm)");
    expect(lines[2]).toBe("Viết đoạn văn nghị luận xã hội.");
  });

  it("reports validation errors for incomplete MCQ blocks", () => {
    const broken = `
Câu 1: Biện pháp tu từ nào được sử dụng?
A. Ẩn dụ
B. So sánh
Đáp án: A
`;
    const res = parseBulkQuestionsText(broken);
    expect(res.questions).toHaveLength(0);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it("splits glued section from AI output in splitGluedSectionQuestions", () => {
    const out = splitGluedSectionQuestions([
      {
        sectionTitle: "PHẦN I. ĐỌC HIỂU",
        sectionPassage: "",
        questionType: "MCQ",
        maxScore: 0.5,
        contentMarkdown: "Phương thức biểu đạt chính?",
        optionA: "Tự sự",
        optionB: "Miêu tả",
        optionC: "Biểu cảm",
        optionD: "Nghị luận. PHẦN II. VIẾT (4.0 điểm)\nEm hãy viết bài văn nghị luận về lòng dũng cảm.",
        correctOption: "C",
        explanationMarkdown: "",
      },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].optionD).toBe("Nghị luận.");
    expect(out[1].sectionTitle).toBe("PHẦN II. VIẾT (4.0 điểm)");
    expect(out[1].questionType).toBe("ESSAY");
    expect(out[1].maxScore).toBe(4);
  });

  it("splits multiple exams locally in parseMultiExamsLocal", () => {
    const multi = `
Đề 1. Ôn tập Thơ mới
Câu 1: Nêu cảm nhận về khổ thơ đầu.
Câu 2: Phân tích biện pháp tu từ.

Đề 2. Ôn tập Truyện ngắn
Câu 1: Nhân vật chính là ai?
A. Lão Hạc
B. Chí Phèo
C. Chị Dậu
D. Vũ Nương
Đáp án: A
`;
    const exams = parseMultiExamsLocal(multi);
    expect(exams).toHaveLength(2);
    expect(exams[0].examType).toBe("ESSAY");
    expect(exams[0].questions[0].maxScore).toBe(5);
    expect(exams[1].examType).toBe("MCQ");
    expect(exams[1].durationMinutes).toBe(15);
  });
});
