import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import { getRoomLeaderboard, normalizePinCode } from "@/lib/game";
import {
  calculateMatchCardsScore,
  MATCH_WRONG_PENALTY_MS,
  parseStoredMatchMeta,
  type StoredMatchMeta,
} from "@/lib/game-deck";

export const dynamic = "force-dynamic";

const matchSchema = z.object({
  playerToken: z.string().trim().min(16).max(128),
  leftToken: z.string().trim().min(4).max(40),
  rightToken: z.string().trim().min(4).max(40),
});

export async function POST(
  req: Request,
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu gửi lên không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = matchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Thông tin ghép cặp không hợp lệ." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync({
    key: `game-match:${pinCode}:${ip}`,
    limit: 600,
    windowMs: 5 * 60 * 1000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Thao tác quá nhanh, vui lòng đợi vài giây rồi thử lại." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const participant = await prisma.gameParticipant.findUnique({
    where: { playerToken: parsed.data.playerToken },
    include: {
      room: {
        select: {
          id: true,
          pinCode: true,
          mode: true,
          status: true,
        },
      },
    },
  });

  if (!participant || participant.room.pinCode !== pinCode) {
    return NextResponse.json(
      { error: "Phiên chơi không hợp lệ hoặc đã hết hạn." },
      { status: 404 }
    );
  }

  if (participant.room.mode !== "MATCH_CARDS") {
    return NextResponse.json(
      { error: "Phòng này không thuộc chế độ Ghép đôi Thần tốc." },
      { status: 400 }
    );
  }

  if (participant.room.status !== "OPEN") {
    const leaderboard = await getRoomLeaderboard(
      participant.room.id,
      50,
      "MATCH_CARDS"
    );
    return NextResponse.json(
      {
        error: "Giáo viên đã đóng phòng chơi này.",
        roomClosed: true,
        leaderboard,
      },
      { status: 403 }
    );
  }

  if (participant.finishedAt) {
    const leaderboard = await getRoomLeaderboard(
      participant.room.id,
      50,
      "MATCH_CARDS"
    );
    return NextResponse.json(
      {
        matched: true,
        alreadyFinished: true,
        finished: true,
        durationMs: participant.durationMs,
        score: participant.score,
        leaderboard,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const meta = parseStoredMatchMeta(participant.metaJson);
  if (!meta) {
    return NextResponse.json(
      { error: "Dữ liệu bảng thẻ không hợp lệ, vui lòng tải lại trang." },
      { status: 500 }
    );
  }

  const { leftToken, rightToken } = parsed.data;

  // Xác thực 2 token đều nằm trong bảng thẻ của chính người chơi này
  const expectedRight = meta.pairs[leftToken];
  const rightExists = meta.rightCards.some((c) => c.token === rightToken);
  if (!expectedRight || !rightExists) {
    return NextResponse.json(
      { error: "Thẻ được chọn không hợp lệ." },
      { status: 400 }
    );
  }

  const alreadyMatchedLeft = meta.matchedLeftTokens.includes(leftToken);
  const alreadyMatchedRight = meta.matchedLeftTokens.some(
    (lt) => meta.pairs[lt] === rightToken
  );
  if (alreadyMatchedLeft || alreadyMatchedRight) {
    return NextResponse.json(
      {
        matched: alreadyMatchedLeft && expectedRight === rightToken,
        alreadyMatched: true,
        leftToken,
        rightToken,
        wrongAttempts: meta.wrongAttempts,
        penaltyMs: meta.wrongAttempts * MATCH_WRONG_PENALTY_MS,
        matchedCount: meta.matchedLeftTokens.length,
        totalPairs: meta.totalPairs,
        finished: false,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const now = new Date();
  const startedAt = participant.questionStartedAt ?? participant.createdAt;
  const nextPairs: Record<string, string> = { ...meta.pairs };
  let isMatch = expectedRight === rightToken;

  // Nếu bộ thẻ vô tình có 2 thẻ cùng mặt sau giống hệt nhau: chấp nhận ghép đúng theo nội dung và hoán đổi ánh xạ cặp chưa ghép
  if (!isMatch) {
    const expectedRightCard = meta.rightCards.find((c) => c.token === expectedRight);
    const chosenRightCard = meta.rightCards.find((c) => c.token === rightToken);
    if (
      expectedRightCard &&
      chosenRightCard &&
      expectedRightCard.text.trim().toLowerCase() ===
        chosenRightCard.text.trim().toLowerCase()
    ) {
      const ownerLeft = Object.keys(nextPairs).find(
        (lt) => nextPairs[lt] === rightToken && !meta.matchedLeftTokens.includes(lt)
      );
      if (ownerLeft) {
        nextPairs[leftToken] = rightToken;
        nextPairs[ownerLeft] = expectedRight;
        isMatch = true;
      }
    }
  }

  const nextMatchedLeft = isMatch
    ? [...meta.matchedLeftTokens, leftToken]
    : meta.matchedLeftTokens;
  const nextWrongAttempts = isMatch ? meta.wrongAttempts : meta.wrongAttempts + 1;
  const isFinished = isMatch && nextMatchedLeft.length >= meta.totalPairs;

  const nextMeta: StoredMatchMeta = {
    ...meta,
    pairs: nextPairs,
    version: meta.version + 1,
    matchedLeftTokens: nextMatchedLeft,
    wrongAttempts: nextWrongAttempts,
  };

  const rawElapsedMs = Math.max(500, now.getTime() - startedAt.getTime());
  const penaltyMs = nextWrongAttempts * MATCH_WRONG_PENALTY_MS;
  const finalDurationMs = isFinished ? rawElapsedMs + penaltyMs : 0;
  const finalScore = isFinished
    ? calculateMatchCardsScore(finalDurationMs, meta.totalPairs)
    : 0;

  // Khóa lạc quan theo metaJson + updatedAt để đảm bảo nguyên tử tuyệt đối kể cả trong cùng 1ms
  const updated = await prisma.gameParticipant.updateMany({
    where: {
      id: participant.id,
      updatedAt: participant.updatedAt,
      metaJson: participant.metaJson,
      finishedAt: null,
    },
    data: {
      metaJson: JSON.stringify(nextMeta),
      correctCount: nextMatchedLeft.length,
      currentIndex: nextMatchedLeft.length,
      ...(isFinished
        ? {
            durationMs: finalDurationMs,
            score: finalScore,
            finishedAt: now,
          }
        : {}),
    },
  });

  if (updated.count === 0) {
    return NextResponse.json(
      { error: "Thao tác đang được xử lý, vui lòng chọn lại." },
      { status: 409 }
    );
  }

  const leftCard = meta.leftCards.find((c) => c.token === leftToken);
  const rightCard = meta.rightCards.find((c) => c.token === rightToken);

  const leaderboard = isFinished
    ? await getRoomLeaderboard(participant.room.id, 50, "MATCH_CARDS")
    : undefined;

  return NextResponse.json(
    {
      matched: isMatch,
      leftToken,
      rightToken,
      front: isMatch ? leftCard?.text ?? "" : undefined,
      back: isMatch ? rightCard?.text ?? "" : undefined,
      note: isMatch ? meta.notesByLeft[leftToken] ?? "" : undefined,
      wrongAttempts: nextWrongAttempts,
      penaltyMs,
      elapsedMs: rawElapsedMs,
      matchedCount: nextMatchedLeft.length,
      totalPairs: meta.totalPairs,
      finished: isFinished,
      durationMs: finalDurationMs,
      score: finalScore,
      leaderboard,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
