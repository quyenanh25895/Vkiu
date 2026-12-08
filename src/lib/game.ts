import { randomBytes, randomInt } from "crypto";
import { prisma } from "@/lib/prisma";

export type GameMode =
  | "CLASSIC"
  | "TEAM_BATTLE"
  | "MILLIONAIRE"
  | "MATCH_CARDS"
  | "POEM_FILL";

export const GAME_MODE_LABELS: Record<string, string> = {
  CLASSIC: "Đấu trường Cá nhân",
  TEAM_BATTLE: "Đấu tổ / Chia đội",
  MILLIONAIRE: "Ai là Triệu phú",
  MATCH_CARDS: "Ghép đôi Thần tốc",
  POEM_FILL: "Điền thơ / Nối vế",
};

export const TEAM_COLOR_PALETTE = [
  "#8F2D22",
  "#244F44",
  "#9A6B2F",
  "#3B4D7A",
  "#6D3B6E",
  "#1F6E78",
] as const;

export const TEAM_PRESETS = [
  {
    id: "four_groups",
    label: "4 Tổ (Tổ 1 – Tổ 4)",
    names: ["Tổ 1", "Tổ 2", "Tổ 3", "Tổ 4"],
  },
  {
    id: "two_literary",
    label: "2 Đội (Sơn Tinh vs Thủy Tinh)",
    names: ["Đội Sơn Tinh", "Đội Thủy Tinh"],
  },
  {
    id: "three_flowers",
    label: "3 Đội (Hoa Sen • Hoa Cúc • Hoa Mai)",
    names: ["Đội Hoa Sen", "Đội Hoa Cúc", "Đội Hoa Mai"],
  },
] as const;

export interface TeamConfig {
  name: string;
  color: string;
}

export interface RoomConfig {
  teams: TeamConfig[];
}

export interface TeamLeaderboardEntry {
  teamName: string;
  color: string;
  memberCount: number;
  finishedCount: number;
  totalScore: number;
  averageScore: number;
  totalCorrect: number;
}

export const GAME_AVATARS = [
  "🦉",
  "📚",
  "🪶",
  "🌸",
  "🦊",
  "🐯",
  "🐼",
  "🎓",
  "✨",
  "🌟",
  "🦋",
  "🪷",
] as const;

export const ALLOWED_SECONDS_PER_QUESTION = [15, 20, 25, 30, 45, 60] as const;
export const MAX_PARTICIPANTS_PER_ROOM = 200;
export const NETWORK_GRACE_MS = 2500;

export interface PublicGameQuestion {
  id: string;
  index: number;
  total: number;
  sectionTitle: string;
  sectionPassage: string;
  contentMarkdown: string;
  imageUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
}

export interface LeaderboardEntry {
  id: string;
  nickname: string;
  avatar: string;
  teamName: string;
  score: number;
  correctCount: number;
  durationMs: number;
  wrongAttempts?: number;
  streak: number;
  bestStreak: number;
  currentIndex: number;
  finished: boolean;
}

export function normalizePinCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

export function sanitizeNickname(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeAvatar(raw: string | undefined): string {
  if (raw && (GAME_AVATARS as readonly string[]).includes(raw)) {
    return raw;
  }
  return GAME_AVATARS[0];
}

export function normalizeTeamNames(raw: string | string[]): TeamConfig[] {
  const pieces = Array.isArray(raw) ? raw : raw.split(/[,;\n\r]+/);
  const seen = new Set<string>();
  const uniqueNames: string[] = [];

  for (const item of pieces) {
    const clean = sanitizeNickname(item).slice(0, 25);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueNames.push(clean);
    if (uniqueNames.length >= 6) break;
  }

  const finalNames =
    uniqueNames.length >= 2
      ? uniqueNames
      : [...TEAM_PRESETS[0].names];

  return finalNames.map((name, idx) => ({
    name,
    color: TEAM_COLOR_PALETTE[idx % TEAM_COLOR_PALETTE.length],
  }));
}

export function parseRoomConfig(configJson: string): RoomConfig {
  try {
    const parsed = JSON.parse(configJson) as {
      teams?: Array<{ name?: unknown; color?: unknown }>;
    };
    if (Array.isArray(parsed?.teams) && parsed.teams.length >= 2) {
      const seen = new Set<string>();
      const valid: TeamConfig[] = [];
      for (const t of parsed.teams) {
        const name = sanitizeNickname(String(t?.name ?? "")).slice(0, 25);
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        const rawColor = typeof t?.color === "string" ? t.color : "";
        const color = /^#[0-9a-fA-F]{6}$/.test(rawColor)
          ? rawColor
          : TEAM_COLOR_PALETTE[valid.length % TEAM_COLOR_PALETTE.length];
        valid.push({ name, color });
        if (valid.length >= 6) break;
      }
      if (valid.length >= 2) {
        return { teams: valid };
      }
    }
  } catch {
    // fallback default
  }
  return { teams: [] };
}

export function generatePlayerToken(): string {
  return randomBytes(16).toString("hex");
}

export async function generateUniquePinCode(): Promise<string> {
  for (let i = 0; i < 15; i++) {
    const candidate = String(randomInt(100000, 1000000));
    const existing = await prisma.gameRoom.findUnique({
      where: { pinCode: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error("Không thể tạo mã PIN mới, vui lòng thử lại.");
}

export function isOptionPopulated(
  q: { optionA: string; optionB: string; optionC: string; optionD: string },
  option: string
): boolean {
  const key = option.trim().toUpperCase();
  if (key === "A") return q.optionA.trim().length > 0;
  if (key === "B") return q.optionB.trim().length > 0;
  if (key === "C") return q.optionC.trim().length > 0;
  if (key === "D") return q.optionD.trim().length > 0;
  return false;
}

export function filterPlayableMcqQuestions<
  T extends {
    questionType: string;
    correctOption: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
  },
>(questions: T[]): T[] {
  return questions.filter((q) => {
    if (q.questionType !== "MCQ") return false;
    const correct = q.correctOption.trim().toUpperCase();
    if (!["A", "B", "C", "D"].includes(correct)) return false;
    const populatedCount = [q.optionA, q.optionB, q.optionC, q.optionD].filter(
      (opt) => opt.trim().length > 0
    ).length;
    return populatedCount >= 2 && isOptionPopulated(q, correct);
  });
}

export async function countPlayableMcqQuestions(quizId: string): Promise<number> {
  const questions = await prisma.question.findMany({
    where: { quizId, questionType: "MCQ" },
    select: {
      questionType: true,
      correctOption: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
    },
  });
  return filterPlayableMcqQuestions(questions).length;
}

export function toPublicGameQuestion(
  q: {
    id: string;
    sectionTitle: string;
    sectionPassage: string;
    contentMarkdown: string;
    imageUrl: string | null;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
  },
  index: number,
  total: number
): PublicGameQuestion {
  return {
    id: q.id,
    index,
    total,
    sectionTitle: q.sectionTitle,
    sectionPassage: q.sectionPassage,
    contentMarkdown: q.contentMarkdown,
    imageUrl: q.imageUrl,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
  };
}

export function calculateGamePoints(params: {
  isCorrect: boolean;
  elapsedMs: number;
  secondsPerQuestion: number;
  newStreak: number;
}): { earnedPoints: number; timedOut: boolean } {
  const limitMs = params.secondsPerQuestion * 1000;
  const timedOut = params.elapsedMs > limitMs + NETWORK_GRACE_MS;

  if (!params.isCorrect || timedOut) {
    return { earnedPoints: 0, timedOut };
  }

  const effectiveElapsedMs = Math.max(0, Math.min(limitMs, params.elapsedMs));
  const remainingRatio = Math.max(0, Math.min(1, (limitMs - effectiveElapsedMs) / limitMs));
  const basePoints = 600;
  const speedBonus = Math.round(400 * remainingRatio);
  const streakBonus = params.newStreak >= 2 ? Math.min(params.newStreak - 1, 5) * 50 : 0;

  return {
    earnedPoints: basePoints + speedBonus + streakBonus,
    timedOut: false,
  };
}

export async function getRoomLeaderboard(
  roomId: string,
  limit = 50,
  mode?: string
): Promise<LeaderboardEntry[]> {
  if (mode === "MATCH_CARDS") {
    const rows = await prisma.gameParticipant.findMany({
      where: { roomId },
      select: {
        id: true,
        nickname: true,
        avatar: true,
        teamName: true,
        score: true,
        correctCount: true,
        durationMs: true,
        streak: true,
        bestStreak: true,
        currentIndex: true,
        finishedAt: true,
        metaJson: true,
        createdAt: true,
      },
    });

    rows.sort((a, b) => {
      const aDone = a.finishedAt !== null;
      const bDone = b.finishedAt !== null;
      if (aDone !== bDone) return aDone ? -1 : 1;
      if (aDone && bDone) {
        if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
        return a.finishedAt!.getTime() - b.finishedAt!.getTime();
      }
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    return rows.slice(0, limit).map((row) => {
      let wrongAttempts = 0;
      try {
        const parsed = JSON.parse(row.metaJson) as { wrongAttempts?: unknown };
        if (typeof parsed?.wrongAttempts === "number" && parsed.wrongAttempts >= 0) {
          wrongAttempts = parsed.wrongAttempts;
        }
      } catch {
        wrongAttempts = 0;
      }
      return {
        id: row.id,
        nickname: row.nickname,
        avatar: row.avatar,
        teamName: row.teamName,
        score: row.score,
        correctCount: row.correctCount,
        durationMs: row.durationMs,
        wrongAttempts,
        streak: row.streak,
        bestStreak: row.bestStreak,
        currentIndex: row.currentIndex,
        finished: Boolean(row.finishedAt),
      };
    });
  }

  const rows = await prisma.gameParticipant.findMany({
    where: { roomId },
    orderBy: [{ score: "desc" }, { finishedAt: "asc" }, { createdAt: "asc" }],
    take: limit,
    select: {
      id: true,
      nickname: true,
      avatar: true,
      teamName: true,
      score: true,
      correctCount: true,
      durationMs: true,
      streak: true,
      bestStreak: true,
      currentIndex: true,
      finishedAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    nickname: row.nickname,
    avatar: row.avatar,
    teamName: row.teamName,
    score: row.score,
    correctCount: row.correctCount,
    durationMs: row.durationMs,
    streak: row.streak,
    bestStreak: row.bestStreak,
    currentIndex: row.currentIndex,
    finished: Boolean(row.finishedAt),
  }));
}

export async function getRoomTeamLeaderboard(
  roomId: string,
  teams: TeamConfig[]
): Promise<TeamLeaderboardEntry[]> {
  if (teams.length === 0) return [];

  const participants = await prisma.gameParticipant.findMany({
    where: { roomId },
    select: {
      teamName: true,
      score: true,
      correctCount: true,
      finishedAt: true,
    },
  });

  const bucket = new Map<
    string,
    {
      teamName: string;
      color: string;
      memberCount: number;
      finishedCount: number;
      totalScore: number;
      totalCorrect: number;
    }
  >();

  for (const t of teams) {
    bucket.set(t.name, {
      teamName: t.name,
      color: t.color,
      memberCount: 0,
      finishedCount: 0,
      totalScore: 0,
      totalCorrect: 0,
    });
  }

  for (const p of participants) {
    const entry = bucket.get(p.teamName);
    if (!entry) continue;
    entry.memberCount += 1;
    if (p.finishedAt) entry.finishedCount += 1;
    entry.totalScore += p.score;
    entry.totalCorrect += p.correctCount;
  }

  return Array.from(bucket.values())
    .map((item) => ({
      ...item,
      averageScore:
        item.memberCount > 0
          ? Math.round(item.totalScore / item.memberCount)
          : 0,
    }))
    .sort((a, b) => {
      if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return b.totalCorrect - a.totalCorrect;
    });
}
