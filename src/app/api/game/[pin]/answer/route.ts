import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import {
  calculateGamePoints,
  filterPlayableMcqQuestions,
  getRoomLeaderboard,
  getRoomTeamLeaderboard,
  isOptionPopulated,
  NETWORK_GRACE_MS,
  normalizePinCode,
  parseRoomConfig,
} from "@/lib/game";
import {
  checkPoemFillAnswers,
  fillPoemTemplate,
  parsePoemFillDeckItems,
} from "@/lib/game-deck";
import {
  getMillionaireLadder,
  getSafeMilestoneScore,
  MILLIONAIRE_MAX_QUESTIONS,
  parseMillionaireMeta,
  type StoredMillionaireMeta,
} from "@/lib/game-millionaire";

export const dynamic = "force-dynamic";

const answerSchema = z.object({
  playerToken: z.string().trim().min(16).max(128),
  questionId: z.string().trim().min(1).max(100),
  selectedOption: z.enum(["A", "B", "C", "D", "TIMEOUT"]).optional(),
  selectedWords: z.array(z.string().trim().max(80)).max(5).optional(),
  timedOut: z.boolean().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ pin: string }> }
) {
  const { pin } = await context.params;
  const pinCode = normalizePinCode(pin);

  if (pinCode.length !== 6) {
    return NextResponse.json(
      { error: "Mã PIN không hợp lệ." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu gửi lên không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Đáp án gửi lên không hợp lệ." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const answerRate = await checkRateLimitAsync({
    key: `game-answer:${pinCode}:${ip}`,
    limit: 300,
    windowMs: 5 * 60 * 1000,
  });
  if (!answerRate.allowed) {
    return NextResponse.json(
      { error: "Quá nhiều lượt gửi đáp án trong thời gian ngắn. Vui lòng thử lại sau." },
      {
        status: 429,
        headers: { "Retry-After": String(answerRate.retryAfterSeconds) },
      }
    );
  }

  const room = await prisma.gameRoom.findUnique({
    where: { pinCode },
    include: {
      quiz: {
        include: {
          questions: {
            orderBy: { order: "asc" },
          },
        },
      },
      deck: {
        select: {
          id: true,
          deckType: true,
          itemsJson: true,
        },
      },
    },
  });

  if (!room) {
    return NextResponse.json(
      { error: "Không tìm thấy phòng chơi." },
      { status: 404 }
    );
  }

  if (room.status !== "OPEN") {
    return NextResponse.json(
      { error: "Giáo viên đã đóng phòng chơi này." },
      { status: 403 }
    );
  }

  const participant = await prisma.gameParticipant.findUnique({
    where: { playerToken: parsed.data.playerToken },
  });

  if (!participant || participant.roomId !== room.id) {
    return NextResponse.json(
      { error: "Phiên người chơi không hợp lệ." },
      { status: 401 }
    );
  }

  // ===== NHÁNH 1: ĐIỀN THƠ / NỐI VẾ CÂU VĂN (POEM_FILL) =====
  if (room.mode === "POEM_FILL") {
    const poemItems = room.deck ? parsePoemFillDeckItems(room.deck.itemsJson) : [];
    if (
      participant.finishedAt ||
      participant.currentIndex >= poemItems.length
    ) {
      return NextResponse.json(
        { error: "Bạn đã hoàn thành toàn bộ câu thơ của phòng này." },
        { status: 409 }
      );
    }

    const currentItem = poemItems[participant.currentIndex];
    if (!currentItem || currentItem.id !== parsed.data.questionId) {
      return NextResponse.json(
        { error: "Câu thơ này đã được ghi nhận trước đó." },
        { status: 409 }
      );
    }

    if (!participant.questionStartedAt) {
      return NextResponse.json(
        { error: "Vui lòng tải câu hỏi hiện tại trước khi gửi đáp án." },
        { status: 409 }
      );
    }

    let answersMap: Record<string, unknown> = {};
    try {
      answersMap = JSON.parse(participant.answersJson);
    } catch {
      answersMap = {};
    }
    if (Object.prototype.hasOwnProperty.call(answersMap, currentItem.id)) {
      return NextResponse.json(
        { error: "Câu thơ này đã được ghi nhận trước đó." },
        { status: 409 }
      );
    }

    const now = new Date();
    const startedAt = participant.questionStartedAt;
    const elapsedMs = Math.max(0, now.getTime() - startedAt.getTime());
    const clientTimedOut = Boolean(parsed.data.timedOut);
    const submittedWords = clientTimedOut ? [] : parsed.data.selectedWords ?? [];

    const rawCorrect =
      !clientTimedOut && checkPoemFillAnswers(submittedWords, currentItem.answers);
    const tentativeStreak = rawCorrect ? participant.streak + 1 : 0;
    const { earnedPoints, timedOut } = calculateGamePoints({
      isCorrect: rawCorrect,
      elapsedMs,
      secondsPerQuestion: room.secondsPerQuestion || 30,
      newStreak: tentativeStreak,
    });

    const isCorrect = rawCorrect && !timedOut;
    const nextStreak = isCorrect ? participant.streak + 1 : 0;
    const nextBestStreak = Math.max(participant.bestStreak, nextStreak);
    const nextCorrectCount = participant.correctCount + (isCorrect ? 1 : 0);
    const nextScore = participant.score + earnedPoints;
    const nextIndex = participant.currentIndex + 1;
    const isFinished = nextIndex >= poemItems.length;

    answersMap[currentItem.id] = {
      selectedWords: clientTimedOut || timedOut ? [] : submittedWords,
      isCorrect,
      earnedPoints,
      timeMs: elapsedMs,
    };

    const updated = await prisma.gameParticipant.updateMany({
      where: {
        id: participant.id,
        currentIndex: participant.currentIndex,
        questionStartedAt: startedAt,
        finishedAt: null,
      },
      data: {
        score: nextScore,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        correctCount: nextCorrectCount,
        currentIndex: nextIndex,
        questionStartedAt: null,
        finishedAt: isFinished ? now : null,
        answersJson: JSON.stringify(answersMap),
      },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: "Đáp án cho câu này đã được ghi nhận." },
        { status: 409 }
      );
    }

    const leaderboard = isFinished
      ? await getRoomLeaderboard(room.id, 50, "POEM_FILL")
      : undefined;

    return NextResponse.json(
      {
        isCorrect,
        timedOut: timedOut || clientTimedOut,
        correctAnswers: currentItem.answers,
        completedText: fillPoemTemplate(currentItem.template, currentItem.answers),
        explanationMarkdown: currentItem.explanation,
        earnedPoints,
        totalScore: nextScore,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        correctCount: nextCorrectCount,
        currentIndex: nextIndex,
        totalQuestions: poemItems.length,
        isFinished,
        leaderboard,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // ===== NHÁNH 2: CLASSIC / TEAM_BATTLE / MILLIONAIRE (MCQ) =====
  if (!parsed.data.selectedOption) {
    return NextResponse.json(
      { error: "Thiếu phương án trả lời." },
      { status: 400 }
    );
  }

  const allMcq = room.quiz ? filterPlayableMcqQuestions(room.quiz.questions) : [];
  const playableQuestions =
    room.mode === "MILLIONAIRE"
      ? allMcq.slice(0, MILLIONAIRE_MAX_QUESTIONS)
      : allMcq;

  if (
    participant.finishedAt ||
    participant.currentIndex >= playableQuestions.length
  ) {
    return NextResponse.json(
      { error: "Bạn đã hoàn thành toàn bộ câu hỏi của phòng này." },
      { status: 409 }
    );
  }

  const currentQuestion = playableQuestions[participant.currentIndex];
  if (!currentQuestion || currentQuestion.id !== parsed.data.questionId) {
    return NextResponse.json(
      { error: "Câu hỏi này đã được ghi nhận trước đó." },
      { status: 409 }
    );
  }

  if (!participant.questionStartedAt) {
    return NextResponse.json(
      { error: "Vui lòng tải câu hỏi hiện tại trước khi gửi đáp án." },
      { status: 409 }
    );
  }

  if (
    parsed.data.selectedOption !== "TIMEOUT" &&
    !isOptionPopulated(currentQuestion, parsed.data.selectedOption)
  ) {
    return NextResponse.json(
      { error: "Lựa chọn không hợp lệ cho câu hỏi này." },
      { status: 400 }
    );
  }

  // Với MILLIONAIRE: chặn chọn phương án đã bị 50:50 loại bỏ
  const millionaireMeta =
    room.mode === "MILLIONAIRE"
      ? parseMillionaireMeta(participant.metaJson)
      : null;
  if (
    millionaireMeta &&
    parsed.data.selectedOption !== "TIMEOUT" &&
    (millionaireMeta.eliminatedByQuestion[currentQuestion.id] ?? []).includes(
      parsed.data.selectedOption
    )
  ) {
    return NextResponse.json(
      { error: "Phương án này đã bị loại bởi quyền 50:50." },
      { status: 400 }
    );
  }

  let answersMap: Record<
    string,
    {
      selected: string;
      isCorrect: boolean;
      earnedPoints: number;
      timeMs: number;
    }
  > = {};
  try {
    answersMap = JSON.parse(participant.answersJson);
  } catch {
    answersMap = {};
  }

  if (Object.prototype.hasOwnProperty.call(answersMap, currentQuestion.id)) {
    return NextResponse.json(
      { error: "Câu hỏi này đã được ghi nhận trước đó." },
      { status: 409 }
    );
  }

  const now = new Date();
  const startedAt = participant.questionStartedAt;
  const elapsedMs = Math.max(0, now.getTime() - startedAt.getTime());

  const correctOption = currentQuestion.correctOption.trim().toUpperCase();
  const rawCorrect =
    parsed.data.selectedOption !== "TIMEOUT" &&
    parsed.data.selectedOption === correctOption;

  // ===== LUẬT RIÊNG CỦA MILLIONAIRE =====
  if (room.mode === "MILLIONAIRE" && millionaireMeta) {
    const ladder = getMillionaireLadder(playableQuestions.length);
    const limitMs = room.secondsPerQuestion * 1000;
    const timedOut = elapsedMs > limitMs + NETWORK_GRACE_MS;
    const isCorrect = rawCorrect && !timedOut;
    const clearedBefore = participant.currentIndex;

    let nextScore: number;
    let nextIndex: number;
    let isFinished: boolean;
    let earnedPoints = 0;
    let nextMeta: StoredMillionaireMeta = millionaireMeta;

    if (isCorrect) {
      nextIndex = participant.currentIndex + 1;
      const rungPoints = ladder[nextIndex - 1]?.points ?? participant.score;
      earnedPoints = Math.max(0, rungPoints - participant.score);
      nextScore = rungPoints;
      isFinished = nextIndex >= playableQuestions.length;
    } else {
      // Sai hoặc hết giờ: dừng ngay và chốt điểm tại mốc an toàn đã vượt qua!
      const safeScore = getSafeMilestoneScore(clearedBefore, ladder);
      nextIndex = participant.currentIndex;
      nextScore = safeScore;
      isFinished = true;
      nextMeta = {
        ...millionaireMeta,
        version: millionaireMeta.version + 1,
        stoppedByWrong: true,
        safeScoreLocked: safeScore,
      };
    }

    const nextStreak = isCorrect ? participant.streak + 1 : 0;
    const nextBestStreak = Math.max(participant.bestStreak, nextStreak);
    const nextCorrectCount = participant.correctCount + (isCorrect ? 1 : 0);

    answersMap[currentQuestion.id] = {
      selected:
        timedOut && parsed.data.selectedOption !== "TIMEOUT"
          ? "TIMEOUT"
          : parsed.data.selectedOption,
      isCorrect,
      earnedPoints,
      timeMs: elapsedMs,
    };

    const updated = await prisma.gameParticipant.updateMany({
      where: {
        id: participant.id,
        currentIndex: participant.currentIndex,
        questionStartedAt: startedAt,
        finishedAt: null,
      },
      data: {
        score: nextScore,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        correctCount: nextCorrectCount,
        currentIndex: nextIndex,
        questionStartedAt: null,
        finishedAt: isFinished ? now : null,
        answersJson: JSON.stringify(answersMap),
        metaJson: JSON.stringify(nextMeta),
      },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: "Đáp án cho câu này đã được ghi nhận." },
        { status: 409 }
      );
    }

    const leaderboard = isFinished
      ? await getRoomLeaderboard(room.id, 50, "MILLIONAIRE")
      : undefined;

    return NextResponse.json(
      {
        isCorrect,
        timedOut: timedOut || parsed.data.selectedOption === "TIMEOUT",
        correctOption,
        explanationMarkdown: currentQuestion.explanationMarkdown,
        earnedPoints,
        totalScore: nextScore,
        safeScoreLocked: nextMeta.safeScoreLocked,
        stoppedByWrong: nextMeta.stoppedByWrong,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        correctCount: nextCorrectCount,
        currentIndex: nextIndex,
        totalQuestions: playableQuestions.length,
        isFinished,
        leaderboard,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // ===== LUẬT CLASSIC / TEAM_BATTLE (GIỮ NGUYÊN 100% TƯƠNG THÍCH NGƯỢC) =====
  const tentativeStreak = rawCorrect ? participant.streak + 1 : 0;
  const { earnedPoints, timedOut } = calculateGamePoints({
    isCorrect: rawCorrect,
    elapsedMs,
    secondsPerQuestion: room.secondsPerQuestion,
    newStreak: tentativeStreak,
  });

  const isCorrect = rawCorrect && !timedOut;
  const nextStreak = isCorrect ? participant.streak + 1 : 0;
  const nextBestStreak = Math.max(participant.bestStreak, nextStreak);
  const nextCorrectCount = participant.correctCount + (isCorrect ? 1 : 0);
  const nextScore = participant.score + earnedPoints;
  const nextIndex = participant.currentIndex + 1;
  const isFinished = nextIndex >= playableQuestions.length;

  answersMap[currentQuestion.id] = {
    selected:
      timedOut && parsed.data.selectedOption !== "TIMEOUT"
        ? "TIMEOUT"
        : parsed.data.selectedOption,
    isCorrect,
    earnedPoints,
    timeMs: elapsedMs,
  };

  const updated = await prisma.gameParticipant.updateMany({
    where: {
      id: participant.id,
      currentIndex: participant.currentIndex,
      questionStartedAt: startedAt,
      finishedAt: null,
    },
    data: {
      score: nextScore,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      correctCount: nextCorrectCount,
      currentIndex: nextIndex,
      questionStartedAt: null,
      finishedAt: isFinished ? now : null,
      answersJson: JSON.stringify(answersMap),
    },
  });

  if (updated.count === 0) {
    return NextResponse.json(
      { error: "Đáp án cho câu này đã được ghi nhận." },
      { status: 409 }
    );
  }

  const { teams } = parseRoomConfig(room.configJson);
  const [leaderboard, teamLeaderboard] = isFinished
    ? await Promise.all([
        getRoomLeaderboard(room.id, 50),
        room.mode === "TEAM_BATTLE"
          ? getRoomTeamLeaderboard(room.id, teams)
          : Promise.resolve([]),
      ])
    : [undefined, undefined];

  return NextResponse.json(
    {
      isCorrect,
      timedOut: timedOut || parsed.data.selectedOption === "TIMEOUT",
      correctOption,
      explanationMarkdown: currentQuestion.explanationMarkdown,
      earnedPoints,
      totalScore: nextScore,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      correctCount: nextCorrectCount,
      currentIndex: nextIndex,
      totalQuestions: playableQuestions.length,
      isFinished,
      leaderboard,
      teamLeaderboard,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
