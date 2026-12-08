/**
 * Trộn đề & trộn đáp án xác định (deterministic) theo attemptId:
 * - Mỗi lượt làm bài có 1 thứ tự câu hỏi / đáp án riêng (chống nhìn bài nhau).
 * - Tải lại trang (F5) trong cùng lượt làm giữ nguyên 100% thứ tự.
 * - Tôn trọng cấu trúc môn Ngữ văn: giữ nguyên nhóm ngữ liệu đọc hiểu và vị trí câu Tự luận (ESSAY),
 *   chỉ trộn các câu Trắc nghiệm (MCQ) trong cùng một phần.
 * - Tự động giữ nguyên thứ tự đáp án A–D với những câu có phương án phụ thuộc vị trí
 *   (VD: "Cả A và B", "Tất cả các đáp án trên"...).
 */

export type CanonicalOptionKey = "A" | "B" | "C" | "D";

export interface ShuffledMcqOption {
  displayLabel: CanonicalOptionKey;
  canonicalKey: CanonicalOptionKey;
  text: string;
}

const OPTION_KEYS: readonly CanonicalOptionKey[] = ["A", "B", "C", "D"];

// Nhận diện phương án có tham chiếu tới chữ cái hoặc vị trí đáp án khác (không nên đảo vị trí)
// Sử dụng ranh giới Unicode (?<![\p{L}\p{N}]) / (?![\p{L}\p{N}]) để tránh khớp nhầm từ tiếng Việt bình thường
// như "Cả bầu trời" (cả b), "Cả cuộc đời" (cả c), "Cả dân tộc" (cả d), "Cả ý nghĩa" (cả ý).
const POSITIONAL_OPTION_PATTERNS: readonly RegExp[] = [
  // "Cả A và B", "A, B và C", "A + B", "A / B", "A & B" (chữ cái A-D đứng độc lập)
  /(?<![\p{L}\p{N}])[abcd](?![\p{L}\p{N}])\s*(?:,|và|&|\+|\/)\s*(?<![\p{L}\p{N}])[abcd](?![\p{L}\p{N}])/iu,
  // "Cả A, B", "Cả hai đáp án", "Cả 3 phương án trên", "Cả hai đều đúng", "Cả 3 ý trên", "Cả 2 nhận định"
  /(?<![\p{L}\p{N}])cả\s+(?:[abcd](?![\p{L}\p{N}])|(?:các\s+)?(?:đáp\s*án|phương\s*án|lựa\s*chọn)(?![\p{L}\p{N}])|(?:hai|ba|bốn|2|3|4)\s+(?:đáp\s*án|phương\s*án|câu|lựa\s*chọn|nhận\s*định|ý|đều|trên|dưới)(?![\p{L}\p{N}]))/iu,
  // "Tất cả các đáp án trên", "Tất cả đều đúng", "Tất cả đúng", "Tất cả sai", "Tất cả các ý trên"
  /(?<![\p{L}\p{N}])tất\s+cả\s+(?:(?:các\s+)?(?:đáp\s*án|phương\s*án|câu|lựa\s*chọn|nhận\s*định|ý|trên|đều|đúng|sai))(?![\p{L}\p{N}])/iu,
  // "Các đáp án trên", "Các câu trên đều đúng", "Đáp án trên", "Phương án dưới"
  /(?<![\p{L}\p{N}])(?:đáp\s*án|phương\s*án|câu|lựa\s*chọn|nhận\s*định|ý)\s+(?:trên|dưới)(?![\p{L}\p{N}])/iu,
  // "Không có đáp án nào đúng", "Không phương án nào đúng"
  /(?<![\p{L}\p{N}])không\s+(?:có\s+)?(?:đáp\s*án|phương\s*án|câu|lựa\s*chọn|ý)\s+nào(?![\p{L}\p{N}])/iu,
];

function hasPositionalOptionText(text: string): boolean {
  return POSITIONAL_OPTION_PATTERNS.some((re) => re.test(text));
}

function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function createPrng(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: readonly T[], seed: string): T[] {
  const arr = [...items];
  const rand = createPrng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Trộn các câu MCQ nằm trong cùng từng phần ngữ liệu, giữ nguyên thứ tự phần và vị trí câu ESSAY.
 */
export function shuffleQuestionsWithinSections<
  T extends {
    id: string;
    sectionTitle?: string;
    sectionPassage?: string;
    questionType: string;
  },
>(questions: readonly T[], seed: string, enabled: boolean): T[] {
  if (!enabled || questions.length < 2) {
    return [...questions];
  }

  // Tách thành các khối liên tiếp cùng section (khớp chính xác logic groupQuestionsBySection)
  const blocks: T[][] = [];
  let currentKey: string | null = null;
  for (const q of questions) {
    const key = `${(q.sectionTitle ?? "").trim()}||${(q.sectionPassage ?? "").trim()}`;
    if (key !== currentKey) {
      blocks.push([q]);
      currentKey = key;
    } else {
      blocks[blocks.length - 1].push(q);
    }
  }

  const output: T[] = [];
  blocks.forEach((block, blockIdx) => {
    const mcqIndices: number[] = [];
    const mcqItems: T[] = [];

    block.forEach((q, idx) => {
      if (q.questionType === "MCQ") {
        mcqIndices.push(idx);
        mcqItems.push(q);
      }
    });

    if (mcqItems.length < 2) {
      output.push(...block);
      return;
    }

    const shuffledMcqs = deterministicShuffle(mcqItems, `${seed}:section:${blockIdx}`);
    const merged = [...block];
    mcqIndices.forEach((slotIdx, i) => {
      merged[slotIdx] = shuffledMcqs[i];
    });
    output.push(...merged);
  });

  return output;
}

/**
 * Trả về danh sách 4 lựa chọn A–D cho câu trắc nghiệm (đã trộn nếu enabled và không chứa phương án phụ thuộc vị trí).
 * `displayLabel` dùng để hiển thị A/B/C/D cho học sinh, `canonicalKey` dùng để lưu & chấm điểm phía server.
 */
export function getShuffledMcqOptions(
  question: {
    id: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
  },
  seed: string,
  enabled: boolean
): ShuffledMcqOption[] {
  const canonical: Array<{ canonicalKey: CanonicalOptionKey; text: string }> = [
    { canonicalKey: "A", text: question.optionA },
    { canonicalKey: "B", text: question.optionB },
    { canonicalKey: "C", text: question.optionC },
    { canonicalKey: "D", text: question.optionD },
  ];

  const hasPositionalReference = canonical.some((opt) =>
    hasPositionalOptionText(opt.text)
  );

  if (!enabled || hasPositionalReference) {
    return canonical.map((opt, idx) => ({
      displayLabel: OPTION_KEYS[idx],
      canonicalKey: opt.canonicalKey,
      text: opt.text,
    }));
  }

  const shuffled = deterministicShuffle(canonical, `${seed}:opts:${question.id}`);
  return shuffled.map((opt, idx) => ({
    displayLabel: OPTION_KEYS[idx],
    canonicalKey: opt.canonicalKey,
    text: opt.text,
  }));
}
