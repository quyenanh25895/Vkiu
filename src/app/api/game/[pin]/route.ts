import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrSetCache } from "@/lib/cache";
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
  parsePoemFillDeckItems,
} from "@/lib/game-deck";
import { MILLIONAIRE_MAX_QUESTIONS } from "@/lib/game-millionaire";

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

  // Cache-aside 3 giây (Upstash Redis + L1 RAM) chịu tải hàng trăm thiết bị poll BXH đồng thời
  const payload = await getOrSetCache(`game-room-state:${pinCode}`, 3, async () => {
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
          select: { title: true, deckType: true, itemsJson: true },
        },
      },
    });

    if (!room) return null;

    const { teams } = parseRoomConfig(room.configJson);

    let deckCount = 0;
    if (room.mode === "MATCH_CARDS" && room.deck) {
      deckCount = parseMatchRoomPairCount(
        room.configJson,
        parsePairDeckItems(room.deck.itemsJson).length
      );
    } else if (room.mode === "POEM_FILL" && room.deck) {
      deckCount = parsePoemFillDeckItems(room.deck.itemsJson).length;
    }

    const [rawQuizCount, participantCount, leaderboard, teamLeaderboard] =
      await Promise.all([
        room.mode === "MATCH_CARDS" || room.mode === "POEM_FILL"
          ? Promise.resolve(deckCount)
          : room.quizId
            ? countPlayableMcqQuestions(room.quizId)
            : Promise.resolve(0),
        prisma.gameParticipant.count({ where: { roomId: room.id } }),
        getRoomLeaderboard(room.id, 50, room.mode),
        room.mode === "TEAM_BATTLE"
          ? getRoomTeamLeaderboard(room.id, teams)
          : Promise.resolve([]),
      ]);

    const totalQuestions =
      room.mode === "MILLIONAIRE"
        ? Math.min(MILLIONAIRE_MAX_QUESTIONS, rawQuizCount)
        : rawQuizCount;

    return {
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
    };
  });

  if (!payload) {
    return NextResponse.json(
      { error: "Không tìm thấy phòng chơi với mã PIN này." },
      { status: 404 }
    );
  }

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
