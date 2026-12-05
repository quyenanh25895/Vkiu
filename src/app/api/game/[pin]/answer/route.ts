import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  calculateGamePoints,
  filterPlayableMcqQuestions,
  getRoomLeaderboard,
  getRoomTeamLeaderboard,
  isOptionPopulated,
  normalizePinCode,
  parseRoomConfig,
} from "@/lib/game";

export const dynamic = "force-dynamic";

const answerSchema = z.object({
  playerToken: z.string().trim().min(16).max(128),
  questionId: z.string().trim().min(1).max(100),
  selectedOption: z.enum(["A", "B", "C", "D", "TIMEOUT"]),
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

  const playableQuestions = room.quiz
    ? filterPlayableMcqQuestions(room.quiz.questions)
    : [];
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

  // Chống gian lận đồng hồ: bắt buộc phải đã gọi /join để mở câu hỏi này trước khi nộp đáp án
  if (!participant.questionStartedAt) {
    return NextResponse.json(
      { error: "Vui lòng tải câu hỏi hiện tại trước khi gửi đáp án." },
      { status: 409 }
    );
  }

  // Kiểm tra phương án đã chọn phải thực sự có nội dung (tránh gửi C/D khi câu chỉ có A/B)
  if (
    parsed.data.selectedOption !== "TIMEOUT" &&
    !isOptionPopulated(currentQuestion, parsed.data.selectedOption)
  ) {
    return NextResponse.json(
      { error: "Lựa chọn không hợp lệ cho câu hỏi này." },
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

  // Chống cộng điểm 2 lần nếu giáo viên chèn thêm câu hỏi trước currentIndex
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
    selected: timedOut && parsed.data.selectedOption !== "TIMEOUT" ? "TIMEOUT" : parsed.data.selectedOption,
    isCorrect,
    earnedPoints,
    timeMs: elapsedMs,
  };

  // Cập nhật nguyên tử theo currentIndex + questionStartedAt để chặn double-submit & race condition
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
