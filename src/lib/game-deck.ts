import { randomBytes, randomInt } from "crypto";
import { z } from "zod";

export const MATCH_WRONG_PENALTY_MS = 3000;
export const MIN_PAIR_DECK_ITEMS = 4;
export const MAX_PAIR_DECK_ITEMS = 30;
export const ALLOWED_MATCH_PAIR_COUNTS = [6, 8, 10] as const;

export const pairItemSchema = z.object({
  id: z.string().trim().min(1).max(40),
  front: z.string().trim().min(1, "Mặt trước không được để trống.").max(160),
  back: z.string().trim().min(1, "Mặt sau không được để trống.").max(240),
  note: z.string().trim().max(400).optional().default(""),
});

export type PairDeckItem = z.infer<typeof pairItemSchema>;

export const pairDeckItemsSchema = z
  .array(pairItemSchema)
  .min(MIN_PAIR_DECK_ITEMS, `Bộ thẻ cần ít nhất ${MIN_PAIR_DECK_ITEMS} cặp hợp lệ.`)
  .max(MAX_PAIR_DECK_ITEMS, `Bộ thẻ tối đa ${MAX_PAIR_DECK_ITEMS} cặp.`);

export interface PublicMatchCard {
  token: string;
  text: string;
}

export interface MatchedPairSummary {
  leftToken: string;
  rightToken: string;
  front: string;
  back: string;
  note: string;
}

export interface PublicMatchBoard {
  leftCards: PublicMatchCard[];
  rightCards: PublicMatchCard[];
  matchedPairs: MatchedPairSummary[];
  wrongAttempts: number;
  totalPairs: number;
  elapsedMs: number;
  penaltyMs: number;
}

export interface StoredMatchMeta {
  version: number;
  totalPairs: number;
  leftCards: PublicMatchCard[];
  rightCards: PublicMatchCard[];
  /** Secret map: leftToken -> rightToken (never sent to client!) */
  pairs: Record<string, string>;
  /** Secret metadata per leftToken for reveal after matching */
  notesByLeft: Record<string, string>;
  matchedLeftTokens: string[];
  wrongAttempts: number;
}

export function sanitizePairItems(
  rawItems: Array<{
    id?: string;
    front: string;
    back: string;
    note?: string;
  }>
): PairDeckItem[] {
  const seenIds = new Set<string>();
  const seenPairs = new Set<string>();
  const cleaned: PairDeckItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const front = rawItems[i].front.replace(/\s+/g, " ").trim().slice(0, 160);
    const back = rawItems[i].back.replace(/\s+/g, " ").trim().slice(0, 240);
    const note = (rawItems[i].note ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
    if (!front || !back) continue;

    const pairKey = `${front.toLowerCase()}|||${back.toLowerCase()}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    let id = (rawItems[i].id ?? "").trim().slice(0, 40);
    if (!id || seenIds.has(id)) {
      id = `p${i + 1}_${randomBytes(3).toString("hex")}`;
    }
    seenIds.add(id);
    cleaned.push({ id, front, back, note });
    if (cleaned.length >= MAX_PAIR_DECK_ITEMS) break;
  }

  return cleaned;
}

export function parsePairDeckItems(itemsJson: string): PairDeckItem[] {
  try {
    const parsed = JSON.parse(itemsJson);
    if (!Array.isArray(parsed)) return [];
    const result: PairDeckItem[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const candidate = parsed[i];
      if (!candidate || typeof candidate !== "object") continue;
      const obj = candidate as Record<string, unknown>;
      const front = typeof obj.front === "string" ? obj.front.trim().slice(0, 160) : "";
      const back = typeof obj.back === "string" ? obj.back.trim().slice(0, 240) : "";
      const note = typeof obj.note === "string" ? obj.note.trim().slice(0, 400) : "";
      const id =
        typeof obj.id === "string" && obj.id.trim()
          ? obj.id.trim().slice(0, 40)
          : `p${i + 1}`;
      if (front && back) {
        result.push({ id, front, back, note });
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function parseMatchRoomPairCount(
  configJson: string,
  availableCount: number
): number {
  const maxAllowed = Math.min(10, availableCount);
  if (maxAllowed <= 0) return 0;
  try {
    const parsed = JSON.parse(configJson) as { pairCount?: unknown };
    const n = Number(parsed?.pairCount);
    if (Number.isInteger(n) && n >= MIN_PAIR_DECK_ITEMS) {
      return Math.min(n, maxAllowed);
    }
  } catch {
    // fallback default
  }
  return Math.min(8, maxAllowed);
}

function cryptoShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function randomCardToken(prefix: "L" | "R"): string {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

/**
 * Tạo bảng thẻ Ghép đôi chống gian lận:
 * - Gán token ngẫu nhiên độc lập cho cột trái và cột phải
 * - Xáo trộn độc lập 2 cột để không thể soi ID/vị trí trên DevTools
 */
export function createMatchBoardMeta(
  allItems: PairDeckItem[],
  pairCount: number
): StoredMatchMeta {
  const count = Math.max(
    MIN_PAIR_DECK_ITEMS,
    Math.min(pairCount, allItems.length, 10)
  );
  const shuffled = cryptoShuffle(allItems);

  // Ưu tiên chọn các cặp có Mặt trước & Mặt sau hoàn toàn duy nhất trên cùng 1 bảng
  const usedFronts = new Set<string>();
  const usedBacks = new Set<string>();
  const uniqueSelected: PairDeckItem[] = [];
  const fallbackPool: PairDeckItem[] = [];

  for (const item of shuffled) {
    const fKey = item.front.trim().toLowerCase();
    const bKey = item.back.trim().toLowerCase();
    if (!usedFronts.has(fKey) && !usedBacks.has(bKey)) {
      usedFronts.add(fKey);
      usedBacks.add(bKey);
      uniqueSelected.push(item);
      if (uniqueSelected.length >= count) break;
    } else {
      fallbackPool.push(item);
    }
  }

  const selected =
    uniqueSelected.length >= count
      ? uniqueSelected
      : [...uniqueSelected, ...fallbackPool].slice(0, count);

  const leftCards: PublicMatchCard[] = [];
  const rightCards: PublicMatchCard[] = [];
  const pairs: Record<string, string> = {};
  const notesByLeft: Record<string, string> = {};

  for (const item of selected) {
    const leftToken = randomCardToken("L");
    const rightToken = randomCardToken("R");
    leftCards.push({ token: leftToken, text: item.front });
    rightCards.push({ token: rightToken, text: item.back });
    pairs[leftToken] = rightToken;
    notesByLeft[leftToken] = item.note;
  }

  return {
    version: 1,
    totalPairs: selected.length,
    leftCards: cryptoShuffle(leftCards),
    rightCards: cryptoShuffle(rightCards),
    pairs,
    notesByLeft,
    matchedLeftTokens: [],
    wrongAttempts: 0,
  };
}

export function parseStoredMatchMeta(metaJson: string): StoredMatchMeta | null {
  try {
    const parsed = JSON.parse(metaJson) as Partial<StoredMatchMeta>;
    if (
      !parsed ||
      typeof parsed.totalPairs !== "number" ||
      !Array.isArray(parsed.leftCards) ||
      !Array.isArray(parsed.rightCards) ||
      !parsed.pairs ||
      typeof parsed.pairs !== "object"
    ) {
      return null;
    }
    return {
      version: typeof parsed.version === "number" ? parsed.version : 1,
      totalPairs: parsed.totalPairs,
      leftCards: parsed.leftCards,
      rightCards: parsed.rightCards,
      pairs: parsed.pairs as Record<string, string>,
      notesByLeft:
        parsed.notesByLeft && typeof parsed.notesByLeft === "object"
          ? (parsed.notesByLeft as Record<string, string>)
          : {},
      matchedLeftTokens: Array.isArray(parsed.matchedLeftTokens)
        ? parsed.matchedLeftTokens.filter((t): t is string => typeof t === "string")
        : [],
      wrongAttempts:
        typeof parsed.wrongAttempts === "number" && parsed.wrongAttempts >= 0
          ? parsed.wrongAttempts
          : 0,
    };
  } catch {
    return null;
  }
}

export function toPublicMatchBoard(
  meta: StoredMatchMeta,
  elapsedMs: number
): PublicMatchBoard {
  const leftTextMap = new Map(meta.leftCards.map((c) => [c.token, c.text]));
  const rightTextMap = new Map(meta.rightCards.map((c) => [c.token, c.text]));

  const matchedPairs: MatchedPairSummary[] = meta.matchedLeftTokens
    .map((leftToken) => {
      const rightToken = meta.pairs[leftToken];
      if (!rightToken) return null;
      return {
        leftToken,
        rightToken,
        front: leftTextMap.get(leftToken) ?? "",
        back: rightTextMap.get(rightToken) ?? "",
        note: meta.notesByLeft[leftToken] ?? "",
      };
    })
    .filter((item): item is MatchedPairSummary => item !== null);

  return {
    leftCards: meta.leftCards,
    rightCards: meta.rightCards,
    matchedPairs,
    wrongAttempts: meta.wrongAttempts,
    totalPairs: meta.totalPairs,
    elapsedMs: Math.max(0, elapsedMs),
    penaltyMs: meta.wrongAttempts * MATCH_WRONG_PENALTY_MS,
  };
}

/**
 * Quy đổi tổng thời gian (gồm cả phạt sai) sang điểm xếp hạng đơn điệu giảm theo thời gian
 * để tương thích cột `score` trên bảng điểm trong khi vẫn hiển thị thời gian chính xác bằng `durationMs`.
 */
export function calculateMatchCardsScore(
  finalDurationMs: number,
  totalPairs: number
): number {
  const safeMs = Math.max(1000, finalDurationMs);
  const seconds = safeMs / 1000;
  // Thời gian chuẩn ~5s/cặp -> điểm tối đa khoảng 10.000, giảm mượt theo từng 0.1 giây
  const targetWindowSec = Math.max(40, totalPairs * 12);
  const raw = Math.round(10000 - (seconds / targetWindowSec) * 8500);
  return Math.max(500, Math.min(10000, raw));
}

export function formatMatchDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0,0 giây";
  const totalTenths = Math.round(ms / 100);
  const totalSec = totalTenths / 10;
  if (totalSec < 60) {
    return `${totalSec.toFixed(1).replace(".", ",")} giây`;
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec - mins * 60;
  return `${mins}p ${remSec.toFixed(1).replace(".", ",")}s`;
}

// ============ ĐIỀN THƠ / NỐI VẾ CÂU VĂN (POEM_FILL) ============

export const MIN_POEM_FILL_ITEMS = 3;
export const MAX_POEM_FILL_ITEMS = 20;
export const ALLOWED_POEM_FILL_SECONDS = [20, 25, 30, 45, 60] as const;

export const poemFillItemSchema = z.object({
  id: z.string().trim().min(1).max(40),
  prompt: z.string().trim().min(3, "Yêu cầu câu hỏi tối thiểu 3 ký tự.").max(220),
  template: z.string().trim().min(4, "Câu thơ khuyết không được để trống.").max(500),
  answers: z.array(z.string().trim().min(1).max(80)).min(1).max(3),
  distractors: z.array(z.string().trim().min(1).max(80)).min(1).max(6),
  explanation: z.string().trim().max(400).optional().default(""),
});

export type PoemFillItem = z.infer<typeof poemFillItemSchema>;

export interface PublicPoemFillQuestion {
  id: string;
  index: number;
  total: number;
  prompt: string;
  template: string;
  blankCount: number;
  wordBank: string[];
}

export function countTemplateBlanks(template: string): number {
  const matches = template.match(/_{2,}/g);
  return matches ? matches.length : 0;
}

export function normalizeTemplateBlanks(template: string): string {
  return template.replace(/_{2,}/g, "___");
}

export function sanitizePoemFillItems(
  rawItems: Array<{
    id?: string;
    prompt: string;
    template: string;
    answers: string[];
    distractors: string[];
    explanation?: string;
  }>
): PoemFillItem[] {
  const seenIds = new Set<string>();
  const cleaned: PoemFillItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const prompt = raw.prompt.replace(/\s+/g, " ").trim().slice(0, 220);
    const template = normalizeTemplateBlanks(
      raw.template.replace(/\r\n/g, "\n").trim()
    ).slice(0, 500);
    const answers = (Array.isArray(raw.answers) ? raw.answers : [])
      .map((a) => String(a).replace(/\s+/g, " ").trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 3);

    const blankCount = countTemplateBlanks(template);
    if (!prompt || blankCount === 0 || blankCount !== answers.length) {
      continue;
    }

    const answerLowerSet = new Set(answers.map((a) => a.toLowerCase()));
    const seenDistractors = new Set<string>();
    const distractors = (Array.isArray(raw.distractors) ? raw.distractors : [])
      .map((d) => String(d).replace(/\s+/g, " ").trim().slice(0, 80))
      .filter((d) => {
        if (!d) return false;
        const low = d.toLowerCase();
        if (answerLowerSet.has(low) || seenDistractors.has(low)) return false;
        seenDistractors.add(low);
        return true;
      })
      .slice(0, 6);

    if (distractors.length === 0) continue;

    const explanation = (raw.explanation ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400);

    let id = (raw.id ?? "").trim().slice(0, 40);
    if (!id || seenIds.has(id)) {
      id = `f${i + 1}_${randomBytes(3).toString("hex")}`;
    }
    seenIds.add(id);

    cleaned.push({
      id,
      prompt,
      template,
      answers,
      distractors,
      explanation,
    });
    if (cleaned.length >= MAX_POEM_FILL_ITEMS) break;
  }

  return cleaned;
}

export function parsePoemFillDeckItems(itemsJson: string): PoemFillItem[] {
  try {
    const parsed = JSON.parse(itemsJson);
    if (!Array.isArray(parsed)) return [];
    const candidates: Array<{
      id?: string;
      prompt: string;
      template: string;
      answers: string[];
      distractors: string[];
      explanation?: string;
    }> = [];
    for (let i = 0; i < parsed.length; i++) {
      const c = parsed[i];
      if (!c || typeof c !== "object") continue;
      const obj = c as Record<string, unknown>;
      candidates.push({
        id: typeof obj.id === "string" ? obj.id : `f${i + 1}`,
        prompt: typeof obj.prompt === "string" ? obj.prompt : "",
        template: typeof obj.template === "string" ? obj.template : "",
        answers: Array.isArray(obj.answers) ? obj.answers.map(String) : [],
        distractors: Array.isArray(obj.distractors) ? obj.distractors.map(String) : [],
        explanation: typeof obj.explanation === "string" ? obj.explanation : "",
      });
    }
    return sanitizePoemFillItems(candidates);
  } catch {
    return [];
  }
}

export function toPublicPoemFillQuestion(
  item: PoemFillItem,
  index: number,
  total: number
): PublicPoemFillQuestion {
  return {
    id: item.id,
    index,
    total,
    prompt: item.prompt,
    template: item.template,
    blankCount: item.answers.length,
    wordBank: cryptoShuffle([...item.answers, ...item.distractors]),
  };
}

export function checkPoemFillAnswers(
  selectedWords: string[],
  correctAnswers: string[]
): boolean {
  if (selectedWords.length !== correctAnswers.length) return false;
  return correctAnswers.every(
    (ans, idx) =>
      (selectedWords[idx] ?? "").replace(/\s+/g, " ").trim().toLowerCase() ===
      ans.replace(/\s+/g, " ").trim().toLowerCase()
  );
}

export function fillPoemTemplate(template: string, words: string[]): string {
  let i = 0;
  return template.replace(/_{2,}/g, () => words[i++] ?? "___");
}
