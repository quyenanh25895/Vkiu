import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth-guard";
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
  parsePoemFillDeckItems,
} from "@/lib/game-deck";
import { MILLIONAIRE_MAX_QUESTIONS } from "@/lib/game-millionaire";
import {
  deleteGameRoom,
  toggleGameRoomStatus,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { HostGameBoard } from "@/components/HostGameBoard";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import {
  ArrowLeft,
  FileEdit,
  Lock,
  Trash2,
  Unlock,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminGameRoomDetailPage({
  params,
}: {
  params: Promise<{ pin: string }>;
}) {
  await requireTeacher();
  const { pin } = await params;
  const pinCode = normalizePinCode(pin);

  if (pinCode.length !== 6) {
    notFound();
  }

  const room = await prisma.gameRoom.findUnique({
    where: { pinCode },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
        },
      },
      deck: {
        select: {
          id: true,
          title: true,
          itemsJson: true,
        },
      },
      _count: { select: { participants: true } },
    },
  });

  if (!room) {
    notFound();
  }

  const { teams } = parseRoomConfig(room.configJson);
  const matchPairCount =
    room.mode === "MATCH_CARDS" && room.deck
      ? parseMatchRoomPairCount(
          room.configJson,
          parsePairDeckItems(room.deck.itemsJson).length
        )
      : 0;
  const poemCount =
    room.mode === "POEM_FILL" && room.deck
      ? parsePoemFillDeckItems(room.deck.itemsJson).length
      : 0;

  const [rawTotal, leaderboard, teamLeaderboard] = await Promise.all([
    room.mode === "MATCH_CARDS"
      ? Promise.resolve(matchPairCount)
      : room.mode === "POEM_FILL"
        ? Promise.resolve(poemCount)
        : room.quizId
          ? countPlayableMcqQuestions(room.quizId)
          : Promise.resolve(0),
    getRoomLeaderboard(room.id, 50, room.mode),
    room.mode === "TEAM_BATTLE"
      ? getRoomTeamLeaderboard(room.id, teams)
      : Promise.resolve([]),
  ]);
  const totalQuestions =
    room.mode === "MILLIONAIRE"
      ? Math.min(rawTotal, MILLIONAIRE_MAX_QUESTIONS)
      : rawTotal;
  const isOpen = room.status === "OPEN";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/quan-tri/game"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#57534E] hover:text-[#8F2D22]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại danh sách Đấu trường</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {room.quiz && (
            <Link
              href={`/quan-tri/de-thi/${room.quiz.id}`}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
            >
              <FileEdit className="h-3.5 w-3.5" />
              <span>Sửa bộ câu hỏi gốc</span>
            </Link>
          )}
          {room.deck && (
            <Link
              href="/quan-tri/game?tab=decks"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
            >
              <FileEdit className="h-3.5 w-3.5" />
              <span>Quản lý bộ thẻ gốc</span>
            </Link>
          )}

          <AdminActionForm
            action={toggleGameRoomStatus}
            successMessage={
              isOpen
                ? `Đã đóng phòng PIN ${room.pinCode}.`
                : `Đã mở lại phòng PIN ${room.pinCode}!`
            }
            pendingMessage="Đang cập nhật phòng..."
          >
            <input type="hidden" name="id" value={room.id} />
            <input
              type="hidden"
              name="status"
              value={isOpen ? "CLOSED" : "OPEN"}
            />
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
            >
              {isOpen ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Đóng phòng</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Mở lại phòng</span>
                </>
              )}
            </button>
          </AdminActionForm>

          <AdminActionForm
            action={deleteGameRoom}
            successMessage={`Đã xóa phòng PIN ${room.pinCode}.`}
            pendingMessage="Đang xóa phòng..."
          >
            <input type="hidden" name="id" value={room.id} />
            <input type="hidden" name="redirectToList" value="1" />
            <ConfirmSubmitButton
              confirmMessage={`Xóa phòng PIN ${room.pinCode} và toàn bộ kết quả người chơi trong phòng này?`}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Xóa phòng</span>
            </ConfirmSubmitButton>
          </AdminActionForm>
        </div>
      </div>

      <HostGameBoard
        pinCode={room.pinCode}
        mode={room.mode}
        teams={teams}
        initialTitle={room.title}
        initialStatus={room.status}
        secondsPerQuestion={room.secondsPerQuestion}
        totalQuestions={totalQuestions}
        initialParticipantCount={room._count.participants}
        initialLeaderboard={leaderboard}
        initialTeamLeaderboard={teamLeaderboard}
      />
    </div>
  );
}
