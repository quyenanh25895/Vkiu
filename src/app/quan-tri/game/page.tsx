import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  filterPlayableMcqQuestions,
  GAME_MODE_LABELS,
} from "@/lib/game";
import {
  deleteGameRoom,
  toggleGameRoomStatus,
} from "@/app/quan-tri/actions";
import { AdminActionForm } from "@/components/AdminActionForm";
import { AdminGameTabs } from "@/components/AdminGameTabs";
import { AiGameGenerator } from "@/components/AiGameGenerator";
import { ExistingQuizRoomForm } from "@/components/ExistingQuizRoomForm";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import {
  ExternalLink,
  Gamepad2,
  Layers,
  Lock,
  PlusCircle,
  Shield,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminGamePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; tab?: string }>;
}) {
  await requireTeacher();
  const { error, tab } = await searchParams;
  const activeTab = tab === "decks" ? "decks" : "rooms";

  const [quizzes, rooms, roomCount, decks] = await Promise.all([
    activeTab === "rooms"
      ? prisma.quiz.findMany({
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            targetGrade: true,
            questions: {
              select: {
                id: true,
                questionType: true,
                correctOption: true,
                optionA: true,
                optionB: true,
                optionC: true,
                optionD: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    activeTab === "rooms"
      ? prisma.gameRoom.findMany({
          orderBy: { createdAt: "desc" },
          include: {
            quiz: {
              select: {
                id: true,
                title: true,
                questions: {
                  select: {
                    id: true,
                    questionType: true,
                    correctOption: true,
                    optionA: true,
                    optionB: true,
                    optionC: true,
                    optionD: true,
                  },
                },
              },
            },
            _count: { select: { participants: true } },
          },
        })
      : Promise.resolve([]),
    prisma.gameRoom.count(),
    prisma.gameDeck.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        deckType: true,
        targetGrade: true,
        description: true,
        isPublic: true,
        createdAt: true,
      },
    }),
  ]);

  const playableQuizzes = quizzes
    .map((q) => ({
      id: q.id,
      title: q.title,
      targetGrade: q.targetGrade,
      mcqCount: filterPlayableMcqQuestions(q.questions).length,
    }))
    .filter((q) => q.mcqCount > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#8F2D22]">
            Tương tác trực tiếp trên lớp
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#1C1917] sm:text-3xl">
            Đấu trường &amp; Trò chơi Ngữ văn
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Quản lý toàn bộ phòng chơi PIN 6 số (Cá nhân, Đấu tổ), Vòng quay gọi tên theo lớp và Kho Bộ Thẻ ôn thi.
          </p>
        </div>

        <Link
          href="/choi"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-4 py-2 text-sm font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
        >
          <ExternalLink className="h-4 w-4" />
          <span>Mở Trung tâm Game (/choi)</span>
        </Link>
      </div>

      <AdminGameTabs
        activeTab={activeTab}
        roomCount={roomCount}
        deckCount={decks.length}
      />

      {activeTab === "decks" ? (
        <div className="space-y-5">
          <div className="editorial-card rounded-2xl p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#244F44] text-white shadow-xs">
                <Layers className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg font-bold text-[#1C1917]">
                  Kho Bộ Thẻ &amp; Câu Thơ (GameDeck)
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Hạ tầng bảng dữ liệu <code className="rounded bg-[#F1E9DA] px-1.5 py-0.5 text-xs">GameDeck</code> đã sẵn sàng trên Supabase. Trình tạo AI &amp; soạn thẻ cho <strong>Ghép đôi Thần tốc</strong>, <strong>Lật thẻ Flashcards</strong> và <strong>Điền thơ / Nối vế</strong> sẽ mở tại tab này ở Giai đoạn 2 &amp; Giai đoạn 3.
                </p>
              </div>
            </div>

            {decks.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {decks.map((deck) => (
                  <div
                    key={deck.id}
                    className="min-w-0 rounded-xl border border-[#E5DCCB] bg-[#FAF6EE] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#244F44]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#244F44]">
                        {deck.deckType === "POEM_FILL"
                          ? "Điền thơ"
                          : "Bộ thẻ ghép đôi / Flashcards"}
                      </span>
                      {deck.targetGrade && (
                        <span className="text-xs font-semibold text-[#57534E]">
                          Lớp {deck.targetGrade}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-semibold text-[#1C1917]">
                      {deck.title}
                    </p>
                    {deck.description && (
                      <p className="mt-1 text-xs text-[#57534E]">
                        {deck.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8F2D22]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    Giai đoạn 2 (Sắp triển khai)
                  </p>
                  <p className="mt-1.5 font-semibold text-[#1C1917]">
                    Ghép đôi Thần tốc &amp; Lật thẻ Flashcards 2 mặt
                  </p>
                  <p className="mt-1 text-xs text-[#57534E]">
                    AI tạo 1 bộ thẻ Tác phẩm – Tác giả / Biện pháp tu từ → dùng chung cho cả thi đấu tính giây theo mã PIN và học sinh tự lật thẻ ôn thi miễn phí tại <strong>/choi</strong>.
                  </p>
                </div>
                <div className="min-w-0 rounded-2xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#244F44]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    Giai đoạn 3 (Sắp triển khai)
                  </p>
                  <p className="mt-1.5 font-semibold text-[#1C1917]">
                    Điền thơ / Nối vế &amp; Ai là Triệu phú Văn học
                  </p>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Ghép mảnh từ hoàn chỉnh câu thơ kiểu Duolingo và thang 15 bậc Triệu phú có 3 quyền trợ giúp (50:50, Hỏi cô AI, Đổi câu).
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {error === "no_mcq" && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Đề vừa chọn chưa có câu hỏi Trắc nghiệm (MCQ) hợp lệ nên chưa thể mở phòng Game. Vui lòng chọn đề có ít nhất 1 câu trắc nghiệm hoặc dùng AI tạo nhanh bên dưới.
            </div>
          )}
          {(error === "invalid" || error === "not_found") && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Không thể mở phòng từ lựa chọn vừa rồi. Vui lòng kiểm tra lại đề thi.
            </div>
          )}

          {/* Hàng trên: AI tạo nhanh + Mở phòng từ đề có sẵn */}
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="min-w-0">
              <AiGameGenerator />
            </div>

            <div className="editorial-card min-w-0 rounded-2xl p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#244F44] text-white shadow-xs">
                  <PlusCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-lg font-bold text-[#1C1917]">
                    Mở phòng từ Đề sẵn có
                  </h2>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    Chọn đề trắc nghiệm đã soạn trong kho đề để mở phòng <strong>Cá nhân</strong> hoặc <strong>Đấu tổ / Chia đội</strong>.
                  </p>
                </div>
              </div>

              {playableQuizzes.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-5 text-sm text-[#57534E]">
                  Hiện chưa có đề nào chứa câu hỏi Trắc nghiệm (MCQ). Cô có thể dùng ô{" "}
                  <strong>AI tạo nhanh bộ câu hỏi Game</strong> bên cạnh hoặc thêm câu trắc nghiệm trong mục{" "}
                  <Link
                    href="/quan-tri/de-thi"
                    className="font-semibold text-[#8F2D22] underline"
                  >
                    Đề luyện tập &amp; Câu hỏi
                  </Link>
                  .
                </div>
              ) : (
                <ExistingQuizRoomForm quizzes={playableQuizzes} />
              )}
            </div>
          </div>

          {/* Danh sách phòng đã tạo */}
          <div className="editorial-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-5 w-5 text-[#8F2D22]" />
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                Các phòng Đấu trường đã tạo ({rooms.length})
              </h2>
            </div>

            {rooms.length === 0 ? (
              <p className="mt-4 text-sm text-[#57534E]">
                Chưa có phòng Game nào. Hãy tạo phòng đầu tiên bằng 1 trong 2 khung phía trên!
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#ECE3D3]">
                {rooms.map((room) => {
                  const mcqCount = room.quiz
                    ? filterPlayableMcqQuestions(room.quiz.questions).length
                    : 0;
                  const isOpen = room.status === "OPEN";
                  const isTeam = room.mode === "TEAM_BATTLE";
                  return (
                    <div
                      key={room.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg border border-[#B8925A]/60 bg-[#FAF5EA] px-2.5 py-0.5 font-mono text-sm font-bold tracking-widest text-[#8F2D22]">
                            PIN: {room.pinCode}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              isTeam
                                ? "bg-[#244F44]/12 text-[#244F44]"
                                : "bg-[#FAF5EA] text-[#8F2D22]"
                            }`}
                          >
                            {isTeam && <Shield className="h-3 w-3" />}
                            {GAME_MODE_LABELS[room.mode] ?? room.mode}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isOpen
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-[#57534E]/15 text-[#4A433C]"
                            }`}
                          >
                            {isOpen ? "Đang mở" : "Đã đóng"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-[#57534E]">
                            <Users className="h-3.5 w-3.5" />
                            {room._count.participants} lượt chơi
                          </span>
                        </div>

                        <p className="mt-1.5 font-semibold text-[#1C1917]">
                          {room.title}
                        </p>
                        <p className="text-xs text-[#57534E]">
                          {mcqCount} câu MCQ • {room.secondsPerQuestion} giây/câu • Tạo ngày{" "}
                          {room.createdAt.toLocaleDateString("vi-VN")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/quan-tri/game/${room.pinCode}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#8F2D22] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#732219]"
                        >
                          <Gamepad2 className="h-3.5 w-3.5" />
                          <span>Màn hình chiếu &amp; BXH</span>
                        </Link>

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
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D8CCB8] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#3A332C] hover:bg-[#F7F1E5]"
                          >
                            {isOpen ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                <span>Đóng phòng</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" />
                                <span>Mở lại</span>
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
                          <ConfirmSubmitButton
                            confirmMessage={`Xóa phòng PIN ${room.pinCode} cùng toàn bộ bảng xếp hạng của phòng này? (Đề gốc không bị xóa)`}
                            title="Xóa phòng"
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </ConfirmSubmitButton>
                        </AdminActionForm>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
