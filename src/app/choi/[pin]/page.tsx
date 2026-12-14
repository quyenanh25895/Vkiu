import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  countPlayableMcqQuestions,
  getRoomLeaderboard,
  getRoomTeamLeaderboard,
  normalizePinCode,
  parseRoomConfig,
} from "@/lib/game";
import {
  MIN_POEM_FILL_ITEMS,
  parseMatchRoomPairCount,
  parsePairDeckItems,
  parsePoemFillDeckItems,
} from "@/lib/game-deck";
import {
  MILLIONAIRE_MAX_QUESTIONS,
  MILLIONAIRE_MIN_QUESTIONS,
} from "@/lib/game-millionaire";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { GamePlayerArena } from "@/components/GamePlayerArena";
import { MatchCardsArena } from "@/components/MatchCardsArena";
import { PoemFillArena } from "@/components/PoemFillArena";
import { MillionaireArena } from "@/components/MillionaireArena";

export const dynamic = "force-dynamic";

export default async function PlayRoomPage({
  params,
}: {
  params: Promise<{ pin: string }>;
}) {
  const { pin } = await params;
  const pinCode = normalizePinCode(pin);

  const [session, room] = await Promise.all([
    auth(),
    pinCode.length === 6
      ? prisma.gameRoom.findUnique({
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
            deck: {
              select: {
                id: true,
                itemsJson: true,
                isPublic: true,
              },
            },
          },
        })
      : null,
  ]);

  let defaultNickname = "";
  if (session?.user?.id) {
    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { fullName: true, isActive: true },
    });
    if (dbUser?.isActive && dbUser.fullName) {
      defaultNickname = dbUser.fullName.slice(0, 25);
    }
  }

  if (!room) {
    return (
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12">
          <div className="editorial-card rounded-3xl p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#1C1917]">
              Không tìm thấy phòng chơi
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Mã PIN <strong className="break-all">{pin}</strong> không tồn tại hoặc đã bị xóa. Vui lòng kiểm tra lại mã PIN từ giáo viên.
            </p>
            <Link
              href="/choi"
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#8F2D22] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#732219]"
            >
              Nhập mã PIN khác
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { teams } = parseRoomConfig(room.configJson);
  const isMatchMode = room.mode === "MATCH_CARDS";
  const isPoemMode = room.mode === "POEM_FILL";
  const isMillionaireMode = room.mode === "MILLIONAIRE";

  const matchPairCount =
    isMatchMode && room.deck
      ? parseMatchRoomPairCount(
          room.configJson,
          parsePairDeckItems(room.deck.itemsJson).length
        )
      : 0;

  const poemCount =
    isPoemMode && room.deck
      ? parsePoemFillDeckItems(room.deck.itemsJson).length
      : 0;

  const [rawMcqCount, initialLeaderboard, initialTeamLeaderboard] =
    await Promise.all([
      isMatchMode || isPoemMode
        ? Promise.resolve(0)
        : room.quizId
          ? countPlayableMcqQuestions(room.quizId)
          : Promise.resolve(0),
      getRoomLeaderboard(room.id, 50, room.mode),
      room.mode === "TEAM_BATTLE"
        ? getRoomTeamLeaderboard(room.id, teams)
        : Promise.resolve([]),
    ]);

  const totalQuestions = isMatchMode
    ? matchPairCount
    : isPoemMode
      ? poemCount
      : isMillionaireMode
        ? Math.min(rawMcqCount, MILLIONAIRE_MAX_QUESTIONS)
        : rawMcqCount;

  const isInsufficient =
    totalQuestions === 0 ||
    (isPoemMode && poemCount < MIN_POEM_FILL_ITEMS) ||
    (isMillionaireMode && rawMcqCount < MILLIONAIRE_MIN_QUESTIONS);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {isInsufficient ? (
          <div className="editorial-card mx-auto max-w-lg rounded-3xl p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#1C1917]">
              {isMatchMode
                ? "Phòng chưa đủ cặp thẻ"
                : isPoemMode
                  ? "Phòng chưa đủ câu thơ"
                  : isMillionaireMode
                    ? "Đề Triệu phú chưa đủ số câu"
                    : "Phòng chưa có câu hỏi"}
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              {isMatchMode
                ? "Bộ thẻ của phòng này hiện chưa có đủ tối thiểu 4 cặp thẻ hợp lệ."
                : isPoemMode
                  ? `Bộ câu Điền thơ của phòng này cần tối thiểu ${MIN_POEM_FILL_ITEMS} câu hợp lệ.`
                  : isMillionaireMode
                    ? `Chế độ Ai là Triệu phú cần tối thiểu ${MILLIONAIRE_MIN_QUESTIONS} câu hỏi trắc nghiệm hợp lệ.`
                    : "Đề thi của phòng này hiện chưa có câu hỏi trắc nghiệm hợp lệ."}
            </p>
            <Link
              href="/choi"
              className="mt-5 inline-flex min-h-[42px] items-center rounded-xl bg-[#8F2D22] px-4 py-2 text-sm font-semibold text-white"
            >
              Quay lại nhập PIN
            </Link>
          </div>
        ) : isMatchMode ? (
          <MatchCardsArena
            key={room.pinCode}
            pinCode={room.pinCode}
            roomTitle={room.title}
            roomStatus={room.status}
            totalPairs={totalQuestions}
            publicDeckId={room.deck?.isPublic ? room.deck.id : null}
            defaultNickname={defaultNickname}
            initialLeaderboard={initialLeaderboard}
          />
        ) : isPoemMode ? (
          <PoemFillArena
            key={room.pinCode}
            pinCode={room.pinCode}
            roomTitle={room.title}
            roomStatus={room.status}
            secondsPerQuestion={room.secondsPerQuestion}
            totalQuestions={totalQuestions}
            defaultNickname={defaultNickname}
            initialLeaderboard={initialLeaderboard}
          />
        ) : isMillionaireMode ? (
          <MillionaireArena
            key={room.pinCode}
            pinCode={room.pinCode}
            roomTitle={room.title}
            roomStatus={room.status}
            secondsPerQuestion={room.secondsPerQuestion}
            totalQuestions={totalQuestions}
            defaultNickname={defaultNickname}
            initialLeaderboard={initialLeaderboard}
          />
        ) : (
          <GamePlayerArena
            pinCode={room.pinCode}
            roomMode={room.mode}
            teams={teams}
            roomTitle={room.title}
            roomStatus={room.status}
            secondsPerQuestion={room.secondsPerQuestion}
            totalQuestions={totalQuestions}
            defaultNickname={defaultNickname}
            initialLeaderboard={initialLeaderboard}
            initialTeamLeaderboard={initialTeamLeaderboard}
          />
        )}
      </main>
      <Footer />
    </div>
  );
}
