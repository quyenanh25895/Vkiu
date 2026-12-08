import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  countPlayableMcqQuestions,
  getRoomLeaderboard,
  getRoomTeamLeaderboard,
  normalizePinCode,
  parseRoomConfig,
} from "@/lib/game";
import {
  parseMatchRoomPairCount,
  parsePairDeckItems,
} from "@/lib/game-deck";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ pin: string }> }
) {
  const { pin } = await context.params;
  const pinCode = normalizePinCode(pin);

  if (pinCode.length !== 6) {
    return NextResponse.json(
      { error: "Mã PIN phải gồm đúng 6 chữ số." },
      { status: 400 }
    );
  }

  const room = await prisma.gameRoom.findUnique({
    where: { pinCode },
    select: {
      id: true,
      pinCode: true,
      mode: true,
      quizId: true,
      deckId: true,
      title: true,
      status: true,
      secondsPerQuestion: true,
      configJson: true,
      createdAt: true,
      quiz: {
        select: { title: true },
      },
      deck: {
        select: { title: true, itemsJson: true },
      },
    },
  });

  if (!room) {
    return NextResponse.json(
      { error: "Không tìm thấy phòng chơi với mã PIN này." },
      { status: 404 }
    );
  }

  const { teams } = parseRoomConfig(room.configJson);

  const matchPairCount =
    room.mode === "MATCH_CARDS" && room.deck
      ? parseMatchRoomPairCount(
          room.configJson,
          parsePairDeckItems(room.deck.itemsJson).length
        )
      : 0;

  const [totalQuestions, participantCount, leaderboard, teamLeaderboard] =
    await Promise.all([
      room.mode === "MATCH_CARDS"
        ? Promise.resolve(matchPairCount)
        : room.quizId
          ? countPlayableMcqQuestions(room.quizId)
          : Promise.resolve(0),
      prisma.gameParticipant.count({ where: { roomId: room.id } }),
      getRoomLeaderboard(room.id, 50, room.mode),
      room.mode === "TEAM_BATTLE"
        ? getRoomTeamLeaderboard(room.id, teams)
        : Promise.resolve([]),
    ]);

  return NextResponse.json(
    {
      room: {
        id: room.id,
        pinCode: room.pinCode,
        mode: room.mode,
        title: room.title,
        quizTitle: room.quiz?.title ?? room.deck?.title ?? room.title,
        status: room.status,
        secondsPerQuestion: room.secondsPerQuestion,
        totalQuestions,
        teams,
        createdAt: room.createdAt,
      },
      participantCount,
      leaderboard,
      teamLeaderboard,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
