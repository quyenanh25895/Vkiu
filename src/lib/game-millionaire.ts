import { randomInt } from "crypto";

/**
 * Logic & cấu hình chống gian lận cho chế độ "Ai là Triệu phú Văn học" (MILLIONAIRE).
 * - Tự động co giãn thang bậc điểm theo số câu MCQ hợp lệ của đề (tối thiểu 5 câu, tối đa 15 câu).
 * - Mốc an toàn: Câu 5 & Câu 10 (hoặc Câu 3 với bộ 5–9 câu).
 * - 3 quyền trợ giúp bảo vệ phía server (lưu nguyên tử trong GameParticipant.metaJson):
 *   1) 50_50: Ẩn 2 đáp án sai ngẫu nhiên.
 *   2) ASK_AI: Gọi Gemini gợi ý tư duy Ngữ văn (cấm tuyệt đối nêu chữ cái đáp án).
 *   3) SKIP: Bỏ qua câu hiện tại an toàn (giữ nguyên mốc và nhảy sang câu kế tiếp).
 */

export const MILLIONAIRE_MIN_QUESTIONS = 5;
export const MILLIONAIRE_MAX_QUESTIONS = 15;

export interface MillionaireRung {
  step: number; // 1-based
  points: number;
  isSafeMilestone: boolean;
}

export interface MillionaireLifelines {
  fiftyFiftyUsed: boolean;
  askAiUsed: boolean;
  skipUsed: boolean;
}

export interface StoredMillionaireMeta {
  version: number;
  lifelines: MillionaireLifelines;
  eliminatedByQuestion: Record<string, Array<"A" | "B" | "C" | "D">>;
  aiHintByQuestion: Record<string, string>;
  skippedQuestionIds: string[];
  stoppedByWrong: boolean;
  safeScoreLocked: number;
}

export interface PublicMillionaireState {
  ladder: MillionaireRung[];
  lifelines: MillionaireLifelines;
  eliminatedOptions: Array<"A" | "B" | "C" | "D">;
  aiHint: string | null;
  stoppedByWrong: boolean;
  safeScoreLocked: number;
}

const FULL_15_POINTS = [
  100, 200, 300, 500, 1000,
  2000, 4000, 8000, 16000, 32000,
  64000, 125000, 250000, 500000, 1000000,
] as const;

export function getMillionaireLadder(totalQuestions: number): MillionaireRung[] {
  const count = Math.max(
    MILLIONAIRE_MIN_QUESTIONS,
    Math.min(MILLIONAIRE_MAX_QUESTIONS, Math.floor(totalQuestions))
  );

  // Nếu có 10..15 câu -> mốc an toàn tại câu 5 và câu 10; nếu 5..9 câu -> mốc an toàn tại câu 3
  const safeSteps = count >= 10 ? new Set([5, 10]) : new Set([3]);

  return FULL_15_POINTS.slice(0, count).map((points, idx) => ({
    step: idx + 1,
    points,
    isSafeMilestone: safeSteps.has(idx + 1),
  }));
}

export function getSafeMilestoneScore(
  clearedSteps: number,
  ladder: MillionaireRung[]
): number {
  let locked = 0;
  for (const rung of ladder) {
    if (rung.step <= clearedSteps && rung.isSafeMilestone) {
      locked = rung.points;
    }
  }
  return locked;
}

export function createEmptyMillionaireMeta(): StoredMillionaireMeta {
  return {
    version: 1,
    lifelines: {
      fiftyFiftyUsed: false,
      askAiUsed: false,
      skipUsed: false,
    },
    eliminatedByQuestion: {},
    aiHintByQuestion: {},
    skippedQuestionIds: [],
    stoppedByWrong: false,
    safeScoreLocked: 0,
  };
}

export function parseMillionaireMeta(metaJson: string): StoredMillionaireMeta {
  const empty = createEmptyMillionaireMeta();
  try {
    const parsed = JSON.parse(metaJson) as Partial<StoredMillionaireMeta>;
    if (!parsed || typeof parsed !== "object") return empty;

    const lifelines: MillionaireLifelines = {
      fiftyFiftyUsed: Boolean(parsed.lifelines?.fiftyFiftyUsed),
      askAiUsed: Boolean(parsed.lifelines?.askAiUsed),
      skipUsed: Boolean(parsed.lifelines?.skipUsed),
    };

    const eliminatedByQuestion: Record<string, Array<"A" | "B" | "C" | "D">> = {};
    if (parsed.eliminatedByQuestion && typeof parsed.eliminatedByQuestion === "object") {
      for (const [k, v] of Object.entries(parsed.eliminatedByQuestion)) {
        if (Array.isArray(v)) {
          eliminatedByQuestion[k] = v.filter(
            (opt): opt is "A" | "B" | "C" | "D" =>
              opt === "A" || opt === "B" || opt === "C" || opt === "D"
          );
        }
      }
    }

    const aiHintByQuestion: Record<string, string> = {};
    if (parsed.aiHintByQuestion && typeof parsed.aiHintByQuestion === "object") {
      for (const [k, v] of Object.entries(parsed.aiHintByQuestion)) {
        if (typeof v === "string") aiHintByQuestion[k] = v;
      }
    }

    return {
      version: typeof parsed.version === "number" ? parsed.version : 1,
      lifelines,
      eliminatedByQuestion,
      aiHintByQuestion,
      skippedQuestionIds: Array.isArray(parsed.skippedQuestionIds)
        ? parsed.skippedQuestionIds.filter((s): s is string => typeof s === "string")
        : [],
      stoppedByWrong: Boolean(parsed.stoppedByWrong),
      safeScoreLocked:
        typeof parsed.safeScoreLocked === "number" && parsed.safeScoreLocked >= 0
          ? parsed.safeScoreLocked
          : 0,
    };
  } catch {
    return empty;
  }
}

export function toPublicMillionaireState(
  meta: StoredMillionaireMeta,
  ladder: MillionaireRung[],
  currentQuestionId: string | null
): PublicMillionaireState {
  return {
    ladder,
    lifelines: meta.lifelines,
    eliminatedOptions: currentQuestionId
      ? meta.eliminatedByQuestion[currentQuestionId] ?? []
      : [],
    aiHint: currentQuestionId ? meta.aiHintByQuestion[currentQuestionId] ?? null : null,
    stoppedByWrong: meta.stoppedByWrong,
    safeScoreLocked: meta.safeScoreLocked,
  };
}

/**
 * Chọn ngẫu nhiên 2 phương án SAI có nội dung để ẩn cho quyền 50:50.
 * Tuyệt đối không bao giờ chọn đáp án đúng.
 */
export function pickFiftyFiftyEliminations(q: {
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string;
}): Array<"A" | "B" | "C" | "D"> {
  const correct = q.correctOption.trim().toUpperCase();
  const candidates: Array<"A" | "B" | "C" | "D"> = [];

  if (correct !== "A" && q.optionA.trim()) candidates.push("A");
  if (correct !== "B" && q.optionB.trim()) candidates.push("B");
  if (correct !== "C" && q.optionC.trim()) candidates.push("C");
  if (correct !== "D" && q.optionD.trim()) candidates.push("D");

  // Xáo trộn bằng crypto.randomInt
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  // Giữ lại ít nhất 1 phương án nhiễu để 50:50 không bao giờ lộ thẳng đáp án với câu 2-3 lựa chọn
  return candidates.slice(0, Math.min(2, Math.max(0, candidates.length - 1)));
}

/**
 * Lớp bảo vệ bổ sung phía Server cho gợi ý của Cô AI:
 * Chặn triệt để trường hợp AI lỡ nhắc ký tự đáp án "đáp án A" / "chọn B" / "phương án C"
 * mà không làm ảnh hưởng các từ tiếng Việt có dấu (như "câu có", "câu bị", "chọn cách").
 */
export function sanitizeAiMillionaireHint(rawHint: string): string {
  const cleaned = rawHint
    .replace(/\r\n/g, " ")
    .replace(/\s+/g, " ")
    .replace(
      /(?:[Đđ]áp\s*án|[Pp]hương\s*án|[Ll]ựa\s*chọn|[Cc]âu|[Cc]họn)\s*(?:đúng\s*(?:là|:)?|:|là)?\s*["'`(]*(?<![\p{L}\p{N}])[ABCD](?![\p{L}\p{N}])["'`)]*/gu,
      "phương án phù hợp nhất"
    )
    .trim()
    .slice(0, 320);

  return (
    cleaned ||
    "Em hãy đọc kỹ lại từ khóa trọng tâm trong câu hỏi và liên hệ với kiến thức Ngữ văn đã học để loại trừ các phương án chưa chính xác."
  );
}
