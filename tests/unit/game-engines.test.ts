import { describe, expect, it } from "vitest";
import {
  calculateGamePoints,
  filterPlayableMcqQuestions,
  NETWORK_GRACE_MS,
  normalizePinCode,
  normalizeTeamNames,
  parseRoomConfig,
  sanitizeAvatar,
  sanitizeNickname,
  toPublicGameQuestion,
} from "@/lib/game";
import {
  calculateMatchCardsScore,
  checkPoemFillAnswers,
  createMatchBoardMeta,
  fillPoemTemplate,
  formatMatchDuration,
  parseMatchRoomPairCount,
  sanitizePairItems,
  sanitizePoemFillItems,
  toPublicMatchBoard,
  toPublicPoemFillQuestion,
} from "@/lib/game-deck";
import {
  getMillionaireLadder,
  getSafeMilestoneScore,
  pickFiftyFiftyEliminations,
  sanitizeAiMillionaireHint,
} from "@/lib/game-millionaire";

describe("TC-GAME: Core Game Engine (game.ts)", () => {
  it("normalizes PIN, nickname, avatar, and team config safely", () => {
    expect(normalizePinCode("12-34 5678")).toBe("123456");
    expect(sanitizeNickname("  Minh\u0007   Anh  ")).toBe("Minh Anh");
    expect(sanitizeAvatar("INVALID")).toBe("🦉");
    expect(sanitizeAvatar("🦊")).toBe("🦊");

    const teams = normalizeTeamNames("Đội A, Đội B, đội a, Đội C");
    expect(teams.map((t) => t.name)).toEqual(["Đội A", "Đội B", "Đội C"]);

    const parsed = parseRoomConfig(JSON.stringify({ teams: [{ name: "Tổ 1", color: "#112233" }, { name: "Tổ 2", color: "bad" }] }));
    expect(parsed.teams).toHaveLength(2);
    expect(parsed.teams[0].color).toBe("#112233");
    expect(parsed.teams[1].color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it("filters playable MCQs and never exposes correctOption in toPublicGameQuestion", () => {
    const playable = filterPlayableMcqQuestions([
      { questionType: "ESSAY", correctOption: "", optionA: "", optionB: "", optionC: "", optionD: "" },
      { questionType: "MCQ", correctOption: "A", optionA: "Đúng", optionB: "", optionC: "", optionD: "" },
      { questionType: "MCQ", correctOption: "B", optionA: "Một", optionB: "Hai", optionC: "Ba", optionD: "Bốn" },
    ]);
    expect(playable).toHaveLength(1);

    const pub = toPublicGameQuestion(
      {
        id: "q1",
        sectionTitle: "",
        sectionPassage: "",
        contentMarkdown: "Câu hỏi?",
        imageUrl: null,
        optionA: "A1",
        optionB: "B1",
        optionC: "C1",
        optionD: "D1",
      },
      0,
      5
    );
    expect("correctOption" in pub).toBe(false);
    expect("explanationMarkdown" in pub).toBe(false);
  });

  it("calculates speed + streak points and enforces timeout grace period", () => {
    const fast = calculateGamePoints({ isCorrect: true, elapsedMs: 1000, secondsPerQuestion: 20, newStreak: 3 });
    const slow = calculateGamePoints({ isCorrect: true, elapsedMs: 18000, secondsPerQuestion: 20, newStreak: 1 });
    expect(fast.timedOut).toBe(false);
    expect(fast.earnedPoints).toBeGreaterThan(slow.earnedPoints);
    // Streak 3 adds (3-1)*50 = 100
    expect(fast.earnedPoints).toBe(600 + Math.round(400 * (19000 / 20000)) + 100);

    // Wrong answer = 0
    expect(calculateGamePoints({ isCorrect: false, elapsedMs: 1000, secondsPerQuestion: 20, newStreak: 0 }).earnedPoints).toBe(0);

    // Beyond limit + NETWORK_GRACE_MS = timedOut & 0 points
    const expired = calculateGamePoints({
      isCorrect: true,
      elapsedMs: 20_000 + NETWORK_GRACE_MS + 100,
      secondsPerQuestion: 20,
      newStreak: 2,
    });
    expect(expired).toEqual({ earnedPoints: 0, timedOut: true });
  });
});

describe("TC-GAME: Match Cards & Poem Fill (game-deck.ts)", () => {
  it("builds anti-cheat Match Cards board without leaking secret pairs map", () => {
    const items = sanitizePairItems([
      { front: "Nguyễn Du", back: "Truyện Kiều", note: "Thơ Nôm lục bát" },
      { front: "Nguyễn Du", back: "Truyện Kiều" }, // duplicate removed
      { front: "Xuân Quỳnh", back: "Sóng" },
      { front: "Quang Dũng", back: "Tây Tiến" },
      { front: "Tố Hữu", back: "Việt Bắc" },
      { front: "Hồ Xuân Hương", back: "Bánh trôi nước" },
    ]);
    expect(items).toHaveLength(5);
    expect(parseMatchRoomPairCount(JSON.stringify({ pairCount: 8 }), 5)).toBe(5);

    const meta = createMatchBoardMeta(items, 5);
    expect(meta.totalPairs).toBe(5);
    expect(Object.keys(meta.pairs)).toHaveLength(5);

    const pub = toPublicMatchBoard(meta, 12_500);
    expect("pairs" in pub).toBe(false);
    expect(pub.leftCards).toHaveLength(5);
    expect(pub.rightCards).toHaveLength(5);

    expect(calculateMatchCardsScore(10_000, 6)).toBeGreaterThan(calculateMatchCardsScore(60_000, 6));
    expect(formatMatchDuration(65_400)).toBe("1p 5,4s");
  });

  it("sanitizes, checks, and fills Poem Fill items accurately", () => {
    const cleaned = sanitizePoemFillItems([
      {
        prompt: "Điền từ còn thiếu",
        template: "Sóng bắt đầu từ _____, gió bắt đầu từ _____",
        answers: ["gió", "đâu"],
        distractors: ["gió", "mây", "biển"], // "gió" duplicate with answer stripped
      },
      {
        prompt: "Sai số chỗ trống",
        template: "Chỉ có 1 chỗ ___",
        answers: ["a", "b"],
        distractors: ["c"],
      },
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].distractors).toEqual(["mây", "biển"]);

    const pub = toPublicPoemFillQuestion(cleaned[0], 0, 1);
    expect("answers" in pub).toBe(false);
    expect(pub.wordBank).toHaveLength(4);

    expect(checkPoemFillAnswers(["  Gió ", "ĐÂU"], ["gió", "đâu"])).toBe(true);
    expect(checkPoemFillAnswers(["mây", "đâu"], ["gió", "đâu"])).toBe(false);
    expect(fillPoemTemplate(cleaned[0].template, ["gió", "đâu"])).toBe(
      "Sóng bắt đầu từ gió, gió bắt đầu từ đâu"
    );
  });
});

describe("TC-GAME-05: Millionaire ladder, 50:50 & AI hint sanitizer", () => {
  it("computes safe milestones for 5-9 and 10-15 question ladders", () => {
    const small = getMillionaireLadder(6);
    expect(small).toHaveLength(6);
    expect(small.filter((r) => r.isSafeMilestone).map((r) => r.step)).toEqual([3]);
    expect(getSafeMilestoneScore(4, small)).toBe(300);

    const full = getMillionaireLadder(15);
    expect(full.filter((r) => r.isSafeMilestone).map((r) => r.step)).toEqual([5, 10]);
    expect(getSafeMilestoneScore(11, full)).toBe(32000);
  });

  it("50:50 never eliminates the correct option and leaves >= 1 distractor", () => {
    for (let i = 0; i < 20; i++) {
      const eliminated = pickFiftyFiftyEliminations({
        optionA: "Sai 1",
        optionB: "Đúng",
        optionC: "Sai 2",
        optionD: "Sai 3",
        correctOption: "B",
      });
      expect(eliminated).toHaveLength(2);
      expect(eliminated).not.toContain("B");
    }
  });

  it("redacts leaked answer letters from AI hints while preserving normal Vietnamese words", () => {
    expect(sanitizeAiMillionaireHint("Em nên chọn đáp án B vì đúng thể thơ.")).not.toMatch(/\bB\b/);
    expect(sanitizeAiMillionaireHint("Hãy chọn phương án C nhé!")).toContain("phương án phù hợp nhất");

    const safe = "Đây là câu có biện pháp nhân hóa, em hãy chọn cách hiểu sâu sắc nhất.";
    expect(sanitizeAiMillionaireHint(safe)).toBe(safe);
  });
});
