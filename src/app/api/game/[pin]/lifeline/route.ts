import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimitAsync, getClientIp } from "@/lib/rate-limit";
import { getOrSetCache } from "@/lib/cache";
import { generateWithGeminiFallback } from "@/lib/gemini";
import {
  filterPlayableMcqQuestions,
  getRoomLeaderboard,
  NETWORK_GRACE_MS,
  normalizePinCode,
} from "@/lib/game";
import {
  getMillionaireLadder,
  MILLIONAIRE_MAX_QUESTIONS,
  MILLIONAIRE_MIN_QUESTIONS,
  parseMillionaireMeta,
  pickFiftyFiftyEliminations,
  sanitizeAiMillionaireHint,
  type StoredMillionaireMeta,
} from "@/lib/game-millionaire";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const lifelineSchema = z.object({
  playerToken: z.string().trim().min(16).max(128),
  questionId: z.string().trim().min(1).max(100),
  type: z.enum(["50_50", "ASK_AI", "SKIP"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ pin: string }> }
) {
  const { pin } = await context.params;
  const pinCode = normalizePinCode(pin);

  if (pinCode.length !== 6) {
    return NextResponse.json({ error: "Mã PIN không hợp lệ." }, { status: 400 });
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

  const parsed = lifelineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Yêu cầu quyền trợ giúp không hợp lệ." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const rate = await checkRateLimitAsync({
    key: `game-lifeline:${pinCode}:${ip}`,
    limit: 120,
    windowMs: 5 * 60 * 1000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Quá nhiều yêu cầu quyền trợ giúp. Vui lòng thử lại sau ít giây." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const room = await prisma.gameRoom.findUnique({
    where: { pinCode },
    include: {
      quiz: {
        include: {
          questions: { orderBy: { order: "asc" } },
        },
      },
    },
  });

  if (!room) {
    return NextResponse.json({ error: "Không tìm thấy phòng chơi." }, { status: 404 });
  }
  if (room.mode !== "MILLIONAIRE") {
    return NextResponse.json(
      { error: "Quyền trợ giúp chỉ dành cho chế độ Ai là Triệu phú Văn học." },
      { status: 400 }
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

  const allMcq = room.quiz ? filterPlayableMcqQuestions(room.quiz.questions) : [];
  const playableQuestions = allMcq.slice(0, MILLIONAIRE_MAX_QUESTIONS);
  if (playableQuestions.length < MILLIONAIRE_MIN_QUESTIONS) {
    return NextResponse.json(
      { error: "Đề Triệu phú không đủ số câu hỏi hợp lệ." },
      { status: 400 }
    );
  }

  if (
    participant.finishedAt ||
    participant.currentIndex >= playableQuestions.length
  ) {
    return NextResponse.json(
      { error: "Bạn đã hoàn thành lượt chơi này." },
      { status: 409 }
    );
  }

  const currentQuestion = playableQuestions[participant.currentIndex];
  if (!currentQuestion || currentQuestion.id !== parsed.data.questionId) {
    return NextResponse.json(
      { error: "Câu hỏi không khớp với tiến độ hiện tại." },
      { status: 409 }
    );
  }

  if (!participant.questionStartedAt) {
    return NextResponse.json(
      { error: "Vui lòng tải câu hỏi trước khi dùng quyền trợ giúp." },
      { status: 409 }
    );
  }

  // Chặn dùng quyền trợ giúp sau khi đã quá hạn thời gian server cho câu hỏi hiện tại
  const elapsedMs = Date.now() - participant.questionStartedAt.getTime();
  const limitMs = (room.secondsPerQuestion || 30) * 1000;
  if (elapsedMs > limitMs + NETWORK_GRACE_MS) {
    return NextResponse.json(
      { error: "Đã hết thời gian câu hỏi này, không thể dùng quyền trợ giúp." },
      { status: 409 }
    );
  }

  const meta = parseMillionaireMeta(participant.metaJson);
  const ladder = getMillionaireLadder(playableQuestions.length);

  // ===== QUYỀN 1: 50:50 =====
  if (parsed.data.type === "50_50") {
    if (meta.lifelines.fiftyFiftyUsed) {
      return NextResponse.json(
        { error: "Bạn đã sử dụng quyền 50:50 trước đó rồi." },
        { status: 409 }
      );
    }

    const eliminated = pickFiftyFiftyEliminations(currentQuestion);
    if (eliminated.length === 0) {
      return NextResponse.json(
        { error: "Câu hỏi này không đủ phương án để dùng 50:50." },
        { status: 400 }
      );
    }

    const nextMeta: StoredMillionaireMeta = {
      ...meta,
      version: meta.version + 1,
      lifelines: { ...meta.lifelines, fiftyFiftyUsed: true },
      eliminatedByQuestion: {
        ...meta.eliminatedByQuestion,
        [currentQuestion.id]: eliminated,
      },
    };

    const updated = await prisma.gameParticipant.updateMany({
      where: {
        id: participant.id,
        metaJson: participant.metaJson,
        currentIndex: participant.currentIndex,
        finishedAt: null,
      },
      data: { metaJson: JSON.stringify(nextMeta) },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: "Quyền trợ giúp vừa được xử lý, vui lòng tải lại." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        type: "50_50",
        eliminatedOptions: eliminated,
        lifelines: nextMeta.lifelines,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // ===== QUYỀN 2: HỎI CÔ AI (Khóa nguyên tử TRƯỚC khi gọi Gemini + cache theo phòng/câu) =====
  if (parsed.data.type === "ASK_AI") {
    if (meta.lifelines.askAiUsed) {
      return NextResponse.json(
        { error: "Bạn đã sử dụng quyền Hỏi cô AI trước đó rồi." },
        { status: 409 }
      );
    }

    // 1. Khóa quyền ASK_AI nguyên tử trong DB trước để chặn race condition gọi Gemini 2 lần
    const claimedMeta: StoredMillionaireMeta = {
      ...meta,
      version: meta.version + 1,
      lifelines: { ...meta.lifelines, askAiUsed: true },
    };
    const claimedJson = JSON.stringify(claimedMeta);

    const claim = await prisma.gameParticipant.updateMany({
      where: {
        id: participant.id,
        metaJson: participant.metaJson,
        currentIndex: participant.currentIndex,
        finishedAt: null,
      },
      data: { metaJson: claimedJson },
    });

    if (claim.count === 0) {
      return NextResponse.json(
        { error: "Quyền Hỏi cô AI đang được xử lý." },
        { status: 409 }
      );
    }

    // 2. Lấy gợi ý từ cache phòng (nếu bạn khác đã hỏi cùng câu này) hoặc gọi Gemini 1 lần duy nhất
    const hintCacheKey = `millionaire-hint:${room.id}:${currentQuestion.id}`;
    let hintText =
      "Em hãy đọc kỹ từ khóa trọng tâm trong câu hỏi và đối chiếu với kiến thức tác giả, tác phẩm hoặc biện pháp tu từ đã học để chọn phương án chính xác nhất.";

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        hintText = await getOrSetCache<string>(hintCacheKey, 3600, async () => {
          const prompt = `Bạn là cô giáo Ngữ văn đang hỗ trợ học sinh dùng quyền "Hỏi cô AI" trong trò chơi Ai là Triệu phú Văn học.

Câu hỏi: ${currentQuestion.contentMarkdown}
Các lựa chọn:
- ${currentQuestion.optionA}
- ${currentQuestion.optionB}
- ${currentQuestion.optionC}
- ${currentQuestion.optionD}

QUY TẮC BẮT BUỘC:
1. Chỉ đưa ra 1–2 câu gợi ý tư duy Ngữ văn ngắn gọn (dưới 45 từ) giúp học sinh tự suy luận.
2. TUYỆT ĐỐI KHÔNG nêu chữ cái đáp án (A, B, C, D) và KHÔNG chép nguyên văn đáp án đúng.
3. Giọng điệu ấm áp, khích lệ kiểu cô giáo Việt Nam. Chỉ trả về đúng đoạn gợi ý, không mở đầu/kết thúc thừa.`;

          const raw = await generateWithGeminiFallback({
            apiKey,
            parts: [{ text: prompt }],
            temperature: 0.3,
          });
          return sanitizeAiMillionaireHint(raw);
        });
      } catch {
        // Giữ fallback thân thiện nếu Gemini tạm bận
      }
    }

    // Ghi lại gợi ý AI (nếu người chơi bấm 50:50 song song làm metaJson thay đổi -> đọc lại & merge để không mất aiHint)
    let savedMeta: StoredMillionaireMeta = {
      ...claimedMeta,
      version: claimedMeta.version + 1,
      aiHintByQuestion: {
        ...claimedMeta.aiHintByQuestion,
        [currentQuestion.id]: hintText,
      },
    };

    const firstWrite = await prisma.gameParticipant.updateMany({
      where: { id: participant.id, metaJson: claimedJson },
      data: { metaJson: JSON.stringify(savedMeta) },
    });

    if (firstWrite.count === 0) {
      const latest = await prisma.gameParticipant.findUnique({
        where: { id: participant.id },
        select: { metaJson: true },
      });
      if (latest) {
        const latestMeta = parseMillionaireMeta(latest.metaJson);
        savedMeta = {
          ...latestMeta,
          version: latestMeta.version + 1,
          lifelines: { ...latestMeta.lifelines, askAiUsed: true },
          aiHintByQuestion: {
            ...latestMeta.aiHintByQuestion,
            [currentQuestion.id]: hintText,
          },
        };
        await prisma.gameParticipant.updateMany({
          where: { id: participant.id, metaJson: latest.metaJson },
          data: { metaJson: JSON.stringify(savedMeta) },
        });
      }
    }

    return NextResponse.json(
      {
        type: "ASK_AI",
        aiHint: hintText,
        lifelines: savedMeta.lifelines,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  // ===== QUYỀN 3: ĐỔI CÂU / VƯỢT QUA AN TOÀN =====
  if (meta.lifelines.skipUsed) {
    return NextResponse.json(
      { error: "Bạn đã sử dụng quyền Vượt câu an toàn trước đó rồi." },
      { status: 409 }
    );
  }

  // Không cho dùng quyền Vượt câu ở câu hỏi cuối cùng (đỉnh Triệu phú phải tự trả lời!)
  if (participant.currentIndex >= playableQuestions.length - 1) {
    return NextResponse.json(
      { error: "Không thể dùng quyền Vượt câu ở bậc cuối cùng (đỉnh Triệu phú)!" },
      { status: 400 }
    );
  }

  let answersMap: Record<string, unknown> = {};
  try {
    answersMap = JSON.parse(participant.answersJson);
  } catch {
    answersMap = {};
  }
  answersMap[currentQuestion.id] = {
    selected: "SKIP",
    isCorrect: true,
    earnedPoints: 0,
    timeMs: elapsedMs,
  };

  const nextIndex = participant.currentIndex + 1;
  const nextCorrectCount = participant.correctCount + 1;
  const isFinished = nextIndex >= playableQuestions.length;
  const now = new Date();
  const safeMilestoneAfter =
    ladder[Math.max(0, nextIndex - 1)]?.points ?? participant.score;
  const nextScore = Math.max(participant.score, safeMilestoneAfter);

  const nextMeta: StoredMillionaireMeta = {
    ...meta,
    version: meta.version + 1,
    lifelines: { ...meta.lifelines, skipUsed: true },
    skippedQuestionIds: [...meta.skippedQuestionIds, currentQuestion.id],
  };

  const updated = await prisma.gameParticipant.updateMany({
    where: {
      id: participant.id,
      metaJson: participant.metaJson,
      currentIndex: participant.currentIndex,
      finishedAt: null,
    },
    data: {
      score: nextScore,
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
      { error: "Yêu cầu vượt câu vừa được xử lý." },
      { status: 409 }
    );
  }

  const leaderboard = isFinished
    ? await getRoomLeaderboard(room.id, 50, "MILLIONAIRE")
    : undefined;

  return NextResponse.json(
    {
      type: "SKIP",
      lifelines: nextMeta.lifelines,
      totalScore: nextScore,
      correctCount: nextCorrectCount,
      currentIndex: nextIndex,
      totalQuestions: playableQuestions.length,
      isFinished,
      leaderboard,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
