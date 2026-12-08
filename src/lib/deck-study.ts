import type { PairDeckItem } from "@/lib/game-deck";

export type StudyModeId = "flashcards" | "survival" | "solo-match" | "true-false";

export interface DeckProgress {
  knownIds: string[];
  xp: number;
  bestSurvivalScore: number;
  bestMatchMs: number | null;
  bestTrueFalseScore: number;
  bestTrueFalseStreak: number;
  totalSessions: number;
}

export const EMPTY_DECK_PROGRESS: DeckProgress = {
  knownIds: [],
  xp: 0,
  bestSurvivalScore: 0,
  bestMatchMs: null,
  bestTrueFalseScore: 0,
  bestTrueFalseStreak: 0,
  totalSessions: 0,
};

export interface MasteryRank {
  level: number;
  label: string;
  colorClass: string;
  nextXp: number | null;
}

const MASTERY_RANKS: Array<{ minXp: number; label: string; colorClass: string }> = [
  { minXp: 0, label: "Khởi động", colorClass: "bg-[#FAF5EA] text-[#8F2D22] border-[#D8CCB8]" },
  { minXp: 150, label: "Thông hiểu", colorClass: "bg-[#EDF5F2] text-[#244F44] border-[#244F44]/25" },
  { minXp: 400, label: "Văn hay", colorClass: "bg-amber-100 text-amber-900 border-amber-300" },
  { minXp: 800, label: "Trạng nguyên", colorClass: "bg-[#8F2D22] text-white border-[#8F2D22]" },
  { minXp: 1400, label: "Bậc thầy Ngữ văn", colorClass: "bg-[#244F44] text-white border-[#244F44]" },
];

export function getMasteryRank(xp: number): MasteryRank {
  let idx = 0;
  for (let i = MASTERY_RANKS.length - 1; i >= 0; i--) {
    if (xp >= MASTERY_RANKS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = MASTERY_RANKS[idx];
  const next = MASTERY_RANKS[idx + 1];
  return {
    level: idx + 1,
    label: current.label,
    colorClass: current.colorClass,
    nextXp: next ? next.minXp : null,
  };
}

export function loadDeckProgress(
  deckId: string,
  validIds: Set<string>
): DeckProgress {
  if (typeof window === "undefined") return EMPTY_DECK_PROGRESS;
  const v2Key = `quizznv_deck_studio_v2_${deckId}`;
  const v1Key = `quizznv_flashcards_known_v1_${deckId}`;

  try {
    const rawV2 = window.localStorage.getItem(v2Key);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<DeckProgress>;
      const knownIds = Array.isArray(parsed.knownIds)
        ? Array.from(
            new Set(
              parsed.knownIds.filter(
                (id): id is string => typeof id === "string" && validIds.has(id)
              )
            )
          )
        : [];
      return {
        knownIds,
        xp: typeof parsed.xp === "number" && parsed.xp >= 0 ? Math.floor(parsed.xp) : 0,
        bestSurvivalScore:
          typeof parsed.bestSurvivalScore === "number" && parsed.bestSurvivalScore >= 0
            ? Math.floor(parsed.bestSurvivalScore)
            : 0,
        bestMatchMs:
          typeof parsed.bestMatchMs === "number" && parsed.bestMatchMs > 0
            ? Math.floor(parsed.bestMatchMs)
            : null,
        bestTrueFalseScore:
          typeof parsed.bestTrueFalseScore === "number" && parsed.bestTrueFalseScore >= 0
            ? Math.floor(parsed.bestTrueFalseScore)
            : 0,
        bestTrueFalseStreak:
          typeof parsed.bestTrueFalseStreak === "number" && parsed.bestTrueFalseStreak >= 0
            ? Math.floor(parsed.bestTrueFalseStreak)
            : 0,
        totalSessions:
          typeof parsed.totalSessions === "number" && parsed.totalSessions >= 0
            ? Math.floor(parsed.totalSessions)
            : 0,
      };
    }

    // Tự động di chuyển dữ liệu v1 cũ nếu có
    const rawV1 = window.localStorage.getItem(v1Key);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      if (Array.isArray(parsedV1)) {
        const knownIds = Array.from(
          new Set(
            parsedV1.filter(
              (id): id is string => typeof id === "string" && validIds.has(id)
            )
          )
        );
        return {
          ...EMPTY_DECK_PROGRESS,
          knownIds,
          xp: knownIds.length * 10,
        };
      }
    }
  } catch {
    // Ignore malformed localStorage
  }

  return EMPTY_DECK_PROGRESS;
}

export function saveDeckProgress(deckId: string, progress: DeckProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `quizznv_deck_studio_v2_${deckId}`,
      JSON.stringify(progress)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function shuffleList<T>(list: readonly T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export interface SurvivalQuizQuestion {
  itemId: string;
  prompt: string;
  correctAnswer: string;
  options: string[];
  note: string;
}

export function buildSurvivalQuizRound(
  items: PairDeckItem[],
  swapSides: boolean
): SurvivalQuizQuestion[] {
  const shuffled = shuffleList(items);

  // Gom toàn bộ đáp án hợp lệ theo cùng một prompt để không lấy đáp án đúng khác làm phương án nhiễu
  const answersByPrompt = new Map<string, Set<string>>();
  for (const item of items) {
    const pKey = (swapSides ? item.back : item.front).trim().toLowerCase();
    const aKey = (swapSides ? item.front : item.back).trim().toLowerCase();
    if (!answersByPrompt.has(pKey)) answersByPrompt.set(pKey, new Set());
    answersByPrompt.get(pKey)!.add(aKey);
  }

  return shuffled.map((item) => {
    const prompt = swapSides ? item.back : item.front;
    const promptNorm = prompt.trim().toLowerCase();
    const correctAnswer = swapSides ? item.front : item.back;
    const forbidden = new Set<string>(answersByPrompt.get(promptNorm) ?? []);
    forbidden.add(correctAnswer.trim().toLowerCase());

    const distractors: string[] = [];

    for (const other of shuffleList(items)) {
      if (other.id === item.id) continue;
      const candidate = (swapSides ? other.front : other.back).trim();
      const norm = candidate.toLowerCase();
      if (!candidate || forbidden.has(norm)) continue;
      forbidden.add(norm);
      distractors.push(candidate);
      if (distractors.length >= 3) break;
    }

    return {
      itemId: item.id,
      prompt,
      correctAnswer,
      options: shuffleList([correctAnswer, ...distractors]),
      note: item.note,
    };
  });
}

export interface TrueFalseStatement {
  id: string;
  itemId: string;
  prompt: string;
  shownAnswer: string;
  actualAnswer: string;
  isTrue: boolean;
  note: string;
}

export function buildTrueFalseStatement(
  items: PairDeckItem[],
  swapSides: boolean,
  lastItemId?: string
): TrueFalseStatement {
  const candidates =
    items.length > 1 && lastItemId
      ? items.filter((i) => i.id !== lastItemId)
      : items;
  const item = candidates[Math.floor(Math.random() * candidates.length)] ?? items[0];
  const prompt = swapSides ? item.back : item.front;
  const promptNorm = prompt.trim().toLowerCase();
  const actualAnswer = swapSides ? item.front : item.back;

  // Loại trừ mọi đáp án vốn cũng hợp lệ cho cùng một prompt (case-insensitive)
  const validAnswersForPrompt = new Set<string>();
  for (const other of items) {
    const otherPrompt = (swapSides ? other.back : other.front).trim().toLowerCase();
    if (otherPrompt === promptNorm) {
      validAnswersForPrompt.add(
        (swapSides ? other.front : other.back).trim().toLowerCase()
      );
    }
  }

  const wrongPool = items
    .map((other) => (swapSides ? other.front : other.back).trim())
    .filter((txt) => txt.length > 0 && !validAnswersForPrompt.has(txt.toLowerCase()));

  const shouldBeTrue = wrongPool.length === 0 || Math.random() < 0.5;
  const shownAnswer = shouldBeTrue
    ? actualAnswer
    : wrongPool[Math.floor(Math.random() * wrongPool.length)];

  return {
    id: `${item.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    itemId: item.id,
    prompt,
    shownAnswer,
    actualAnswer,
    isTrue: shouldBeTrue,
    note: item.note,
  };
}

export interface SoloMatchTile {
  key: string;
  itemId: string;
  text: string;
  note: string;
}

export interface SoloMatchBoardData {
  leftTiles: SoloMatchTile[];
  rightTiles: SoloMatchTile[];
  totalPairs: number;
}

export function buildSoloMatchBoard(
  items: PairDeckItem[],
  maxPairs = 8
): SoloMatchBoardData {
  const shuffled = shuffleList(items);
  const usedFront = new Set<string>();
  const usedBack = new Set<string>();
  const uniquePick: PairDeckItem[] = [];
  const fallback: PairDeckItem[] = [];

  for (const item of shuffled) {
    const f = item.front.trim().toLowerCase();
    const b = item.back.trim().toLowerCase();
    if (!usedFront.has(f) && !usedBack.has(b)) {
      usedFront.add(f);
      usedBack.add(b);
      uniquePick.push(item);
      if (uniquePick.length >= maxPairs) break;
    } else {
      fallback.push(item);
    }
  }

  const picked =
    uniquePick.length >= Math.min(maxPairs, items.length)
      ? uniquePick
      : [...uniquePick, ...fallback].slice(0, Math.min(maxPairs, items.length));

  const leftTiles: SoloMatchTile[] = shuffleList(
    picked.map((item) => ({
      key: `L_${item.id}`,
      itemId: item.id,
      text: item.front,
      note: item.note,
    }))
  );
  const rightTiles: SoloMatchTile[] = shuffleList(
    picked.map((item) => ({
      key: `R_${item.id}`,
      itemId: item.id,
      text: item.back,
      note: item.note,
    }))
  );

  return {
    leftTiles,
    rightTiles,
    totalPairs: picked.length,
  };
}

export type DeckSfxType =
  | "flip"
  | "correct"
  | "wrong"
  | "combo"
  | "victory"
  | "gameover";

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playDeckSfx(type: DeckSfxType, enabled: boolean): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const tone = (
      freq: number,
      startOffset: number,
      dur: number,
      oscType: OscillatorType = "triangle",
      vol = 0.08
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(vol, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (type === "flip") {
      tone(440, 0, 0.08, "sine", 0.05);
    } else if (type === "correct") {
      tone(587.33, 0, 0.14, "triangle", 0.08);
      tone(880, 0.06, 0.18, "triangle", 0.08);
    } else if (type === "combo") {
      tone(587.33, 0, 0.12, "triangle", 0.08);
      tone(783.99, 0.06, 0.14, "triangle", 0.09);
      tone(1046.5, 0.12, 0.22, "triangle", 0.1);
    } else if (type === "wrong") {
      tone(220, 0, 0.16, "sawtooth", 0.06);
      tone(165, 0.08, 0.18, "sawtooth", 0.06);
    } else if (type === "victory") {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, i * 0.08, 0.3, "triangle", 0.09)
      );
    } else if (type === "gameover") {
      [330, 293.66, 246.94].forEach((f, i) =>
        tone(f, i * 0.12, 0.25, "sine", 0.08)
      );
    }
  } catch {
    // Ignore audio context restriction errors
  }
}

export function stopVietnameseSpeech(): void {
  if (!canSpeakVietnamese()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function canSpeakVietnamese(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

export function speakVietnamese(text: string): void {
  if (!canSpeakVietnamese() || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "vi-VN";
    utter.rate = 0.96;
    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith("vi"));
    if (viVoice) utter.voice = viVoice;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech errors
  }
}
