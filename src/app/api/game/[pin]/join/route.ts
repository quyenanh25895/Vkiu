import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  filterPlayableMcqQuestions,
  generatePlayerToken,
  getRoomLeaderboard,
  getRoomTeamLeaderboard,
  MAX_PARTICIPANTS_PER_ROOM,
  normalizePinCode,
  parseRoomConfig,
  sanitizeAvatar,
  sanitizeNickname,
  toPublicGameQuestion,
} from "@/lib/game";

export const dynamic = "force-dynamic";

const joinSchema = z.object({
  playerToken: z.string().trim().min(16).max(128).optional(),
  nickname: z.string().trim().max(40).optional(),
  avatar: z.string().trim().max(16).optional(),
  teamName: z.string().trim().max(40).optional(),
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

  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Thông tin tham gia không hợp lệ." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);

  // Chặn spam quét PIN / tạo lượt mới trước khi truy vấn DB (80 lượt / 5 phút / IP / phòng — an toàn Wi-Fi lớp học)
  if (!parsed.data.playerToken) {
    const joinRate = checkRateLimit({
      key: `game-join:${pinCode}:${ip}`,
      limit: 80,
      windowMs: 5 * 60 * 1000,
    });
    if (!joinRate.allowed) {
      return NextResponse.json(
        {
          error:
            "Có quá nhiều lượt tham gia mới từ mạng này trong thời gian ngắn. Vui lòng đợi vài giây rồi thử lại.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(joinRate.retryAfterSeconds) },
        }
      );
    }
  } else {
    // Trần rộng cho reconnect / next question bằng token (chặn bot spam token giả vào DB)
    const tokenRate = checkRateLimit({
      key: `game-token:${ip}`,
      limit: 400,
      windowMs: 5 * 60 * 1000,
    });
    if (!tokenRate.allowed) {
      return NextResponse.json(
        { error: "Quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau." },
        {
          status: 429,
          headers: { "Retry-After": String(tokenRate.retryAfterSeconds) },
        }
      );
    }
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
      { error: "Không tìm thấy phòng chơi với mã PIN này." },
      { status: 404 }
    );
  }

  const playableQuestions = room.quiz
    ? filterPlayableMcqQuestions(room.quiz.questions)
    : [];
  if (playableQuestions.length === 0) {
    return NextResponse.json(
      { error: "Đề thi trong phòng này chưa có câu hỏi trắc nghiệm hợp lệ." },
      { status: 400 }
    );
  }

  const { teams } = parseRoomConfig(room.configJson);

  const roomPayload = {
    id: room.id,
    pinCode: room.pinCode,
    mode: room.mode,
    title: room.title,
    status: room.status,
    secondsPerQuestion: room.secondsPerQuestion,
    totalQuestions: playableQuestions.length,
    teams,
  };

  // Trường hợp 1: Khôi phục phiên hoặc chuyển sang câu tiếp theo bằng playerToken
  if (parsed.data.playerToken) {
    const existing = await prisma.gameParticipant.findUnique({
      where: { playerToken: parsed.data.playerToken },
    });

    if (existing && existing.roomId === room.id) {
      let answersMap: Record<string, unknown> = {};
      try {
        answersMap = JSON.parse(existing.answersJson);
      } catch {
        answersMap = {};
      }

      // Nếu giáo viên chèn/sửa câu hỏi giữa chừng khiến currentIndex trỏ vào câu đã trả lời,
      // tự động bỏ qua các câu đã trả lời trước đó để không chấm trùng điểm.
      let effectiveIndex = existing.currentIndex;
      while (
        effectiveIndex < playableQuestions.length &&
        Object.prototype.hasOwnProperty.call(
          answersMap,
          playableQuestions[effectiveIndex].id
        )
      ) {
        effectiveIndex += 1;
      }

      const isFinished =
        Boolean(existing.finishedAt) ||
        effectiveIndex >= playableQuestions.length;

      // Nếu đề bị rút ngắn khiến người chơi đã hết câu nhưng DB chưa ghi finishedAt -> chốt ngay vào DB
      if (isFinished && !existing.finishedAt) {
        await prisma.gameParticipant.updateMany({
          where: { id: existing.id, finishedAt: null },
          data: {
            currentIndex: effectiveIndex,
            questionStartedAt: null,
            finishedAt: new Date(),
          },
        });
      }

      if (isFinished || room.status !== "OPEN") {
        const [leaderboard, teamLeaderboard] = await Promise.all([
          getRoomLeaderboard(room.id, 50),
          room.mode === "TEAM_BATTLE"
            ? getRoomTeamLeaderboard(room.id, teams)
            : Promise.resolve([]),
        ]);
        return NextResponse.json(
          {
            room: roomPayload,
            participant: {
              id: existing.id,
              playerToken: existing.playerToken,
              nickname: existing.nickname,
              avatar: existing.avatar,
              teamName: existing.teamName,
              score: existing.score,
              streak: existing.streak,
              bestStreak: existing.bestStreak,
              correctCount: existing.correctCount,
              currentIndex: effectiveIndex,
              finished: isFinished,
            },
            currentQuestion: null,
            remainingSeconds: 0,
            roomClosed: room.status !== "OPEN" && !isFinished,
            leaderboard,
            teamLeaderboard,
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      const now = new Date();
      let startedAt = existing.questionStartedAt;

      if (effectiveIndex !== existing.currentIndex) {
        // Đồng bộ chỉ số mới (sau khi bỏ qua câu đã trả lời do đề thay đổi) và khởi động lại đồng hồ cho câu mới
        await prisma.gameParticipant.updateMany({
          where: {
            id: existing.id,
            currentIndex: existing.currentIndex,
            finishedAt: null,
          },
          data: {
            currentIndex: effectiveIndex,
            questionStartedAt: now,
          },
        });
        startedAt = now;
      } else if (!startedAt) {
        // Đang ở trạng thái nghỉ giữa 2 câu -> bắt đầu đồng hồ server ngay khi cấp câu hỏi mới (atomic)
        const claimed = await prisma.gameParticipant.updateMany({
          where: {
            id: existing.id,
            currentIndex: effectiveIndex,
            questionStartedAt: null,
          },
          data: { questionStartedAt: now },
        });
        if (claimed.count > 0) {
          startedAt = now;
        } else {
          const refreshed = await prisma.gameParticipant.findUnique({
            where: { id: existing.id },
            select: { questionStartedAt: true },
          });
          startedAt = refreshed?.questionStartedAt ?? now;
        }
      }

      const elapsedSeconds = Math.floor(
        Math.max(0, now.getTime() - startedAt.getTime()) / 1000
      );
      const remainingSeconds = Math.max(
        0,
        room.secondsPerQuestion - elapsedSeconds
      );

      const q = playableQuestions[effectiveIndex];
      return NextResponse.json(
        {
          room: roomPayload,
          participant: {
            id: existing.id,
            playerToken: existing.playerToken,
            nickname: existing.nickname,
            avatar: existing.avatar,
            teamName: existing.teamName,
            score: existing.score,
            streak: existing.streak,
            bestStreak: existing.bestStreak,
            correctCount: existing.correctCount,
            currentIndex: effectiveIndex,
            finished: false,
          },
          currentQuestion: toPublicGameQuestion(
            q,
            effectiveIndex,
            playableQuestions.length
          ),
          remainingSeconds,
          roomClosed: false,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Nếu client chỉ gửi playerToken mà không gửi nickname (tự reconnect) nhưng token không tồn tại
    if (!parsed.data.nickname) {
      return NextResponse.json(
        { error: "Phiên chơi trước không còn tồn tại, vui lòng nhập tên để vào lại." },
        { status: 404 }
      );
    }
  }

  // Trường hợp 2: Tham gia mới (nếu client gửi token sai kèm nickname thì cũng tính vào hạn mức join mới)
  if (parsed.data.playerToken) {
    const fallbackJoinRate = checkRateLimit({
      key: `game-join:${pinCode}:${ip}`,
      limit: 80,
      windowMs: 5 * 60 * 1000,
    });
    if (!fallbackJoinRate.allowed) {
      return NextResponse.json(
        {
          error:
            "Có quá nhiều lượt tham gia mới từ mạng này trong thời gian ngắn. Vui lòng đợi vài giây rồi thử lại.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(fallbackJoinRate.retryAfterSeconds) },
        }
      );
    }
  }

  if (room.status !== "OPEN") {
    return NextResponse.json(
      { error: "Phòng chơi hiện đã đóng, không thể tham gia thêm." },
      { status: 403 }
    );
  }

  const nickname = sanitizeNickname(parsed.data.nickname ?? "");
  if (nickname.length < 2 || nickname.length > 25) {
    return NextResponse.json(
      { error: "Tên hiển thị cần dài từ 2 đến 25 ký tự." },
      { status: 400 }
    );
  }

  const participantCount = await prisma.gameParticipant.count({
    where: { roomId: room.id },
  });
  if (participantCount >= MAX_PARTICIPANTS_PER_ROOM) {
    return NextResponse.json(
      { error: `Phòng chơi đã đạt tối đa ${MAX_PARTICIPANTS_PER_ROOM} lượt tham gia.` },
      { status: 429 }
    );
  }

  let selectedTeamName = "";
  if (room.mode === "TEAM_BATTLE") {
    const requestedTeam = sanitizeNickname(parsed.data.teamName ?? "");
    const matched = teams.find((t) => t.name === requestedTeam);
    if (!matched) {
      return NextResponse.json(
        { error: "Vui lòng chọn một đội hợp lệ trước khi bắt đầu thi đấu." },
        { status: 400 }
      );
    }
    selectedTeamName = matched.name;
  }

  const activeUser = await getActiveApiUser();
  const avatar = sanitizeAvatar(parsed.data.avatar);
  const now = new Date();

  const participant = await prisma.gameParticipant.create({
    data: {
      roomId: room.id,
      playerToken: generatePlayerToken(),
      userId: activeUser?.id ?? null,
      nickname,
      avatar,
      teamName: selectedTeamName,
      currentIndex: 0,
      questionStartedAt: now,
    },
  });

  return NextResponse.json(
    {
      room: roomPayload,
      participant: {
        id: participant.id,
        playerToken: participant.playerToken,
        nickname: participant.nickname,
        avatar: participant.avatar,
        teamName: participant.teamName,
        score: participant.score,
        streak: participant.streak,
        bestStreak: participant.bestStreak,
        correctCount: participant.correctCount,
        currentIndex: 0,
        finished: false,
      },
      currentQuestion: toPublicGameQuestion(
        playableQuestions[0],
        0,
        playableQuestions.length
      ),
      remainingSeconds: room.secondsPerQuestion,
      roomClosed: false,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
