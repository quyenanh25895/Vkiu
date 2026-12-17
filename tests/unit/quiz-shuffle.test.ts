import { describe, expect, it } from "vitest";
import {
  getShuffledMcqOptions,
  shuffleQuestionsWithinSections,
} from "@/lib/quiz-shuffle";

describe("TC-QUIZ-07: deterministic quiz shuffling", () => {
  const sampleQuestions = [
    { id: "q1", sectionTitle: "Phần I", sectionPassage: "Ngữ liệu 1", questionType: "MCQ" },
    { id: "q2", sectionTitle: "Phần I", sectionPassage: "Ngữ liệu 1", questionType: "MCQ" },
    { id: "q3", sectionTitle: "Phần I", sectionPassage: "Ngữ liệu 1", questionType: "MCQ" },
    { id: "q4", sectionTitle: "Phần I", sectionPassage: "Ngữ liệu 1", questionType: "ESSAY" },
    { id: "q5", sectionTitle: "Phần II", sectionPassage: "Ngữ liệu 2", questionType: "MCQ" },
    { id: "q6", sectionTitle: "Phần II", sectionPassage: "Ngữ liệu 2", questionType: "MCQ" },
  ];

  it("preserves original order when disabled", () => {
    const out = shuffleQuestionsWithinSections(sampleQuestions, "att_1", false);
    expect(out.map((q) => q.id)).toEqual(["q1", "q2", "q3", "q4", "q5", "q6"]);
  });

  it("is deterministic for same attemptId and never moves ESSAY or crosses section boundaries", () => {
    const run1 = shuffleQuestionsWithinSections(sampleQuestions, "attempt_abc_123", true);
    const run2 = shuffleQuestionsWithinSections(sampleQuestions, "attempt_abc_123", true);

    expect(run1.map((q) => q.id)).toEqual(run2.map((q) => q.id));
    // ESSAY at index 3 stays fixed
    expect(run1[3].id).toBe("q4");
    // Section I stays in indices 0..2, Section II stays in indices 4..5
    expect(new Set(run1.slice(0, 3).map((q) => q.id))).toEqual(new Set(["q1", "q2", "q3"]));
    expect(new Set(run1.slice(4, 6).map((q) => q.id))).toEqual(new Set(["q5", "q6"]));
  });

  it("shuffles MCQ options deterministically while preserving canonicalKey mapping", () => {
    const q = {
      id: "q_normal",
      optionA: "Cả bầu trời xanh thẳm",
      optionB: "Cả cuộc đời tận tụy",
      optionC: "Cả dân tộc anh hùng",
      optionD: "Cả ý nghĩa nhân văn sâu sắc",
    };

    // Normal Vietnamese phrases starting with "Cả b/c/d/ý..." must NOT be locked
    const results = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const opts = getShuffledMcqOptions(q, `seed_${i}`, true);
      expect(opts.map((o) => o.displayLabel)).toEqual(["A", "B", "C", "D"]);
      expect(new Set(opts.map((o) => o.canonicalKey))).toEqual(new Set(["A", "B", "C", "D"]));
      results.add(opts.map((o) => o.canonicalKey).join(""));
    }
    expect(results.size).toBeGreaterThan(1);

    // Same seed yields identical mapping
    expect(getShuffledMcqOptions(q, "seed_fixed", true)).toEqual(
      getShuffledMcqOptions(q, "seed_fixed", true)
    );
  });

  it("locks option order when an option references positional answers (e.g. Cả A và B)", () => {
    const positionalCases = [
      "Cả A và B đều đúng",
      "Tất cả các đáp án trên",
      "Các phương án trên đều sai",
      "Không có đáp án nào đúng",
    ];

    for (const optionD of positionalCases) {
      const opts = getShuffledMcqOptions(
        {
          id: "q_pos",
          optionA: "Ẩn dụ",
          optionB: "Hoán dụ",
          optionC: "Nhân hóa",
          optionD,
        },
        "any_seed",
        true
      );
      expect(opts.map((o) => o.canonicalKey)).toEqual(["A", "B", "C", "D"]);
    }
  });
});
