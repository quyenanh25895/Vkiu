import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  filterPlayableMcqQuestions,
  GAME_MODE_LABELS,
} from "@/lib/game";
import {
  MIN_PAIR_DECK_ITEMS,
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
import { PinEntryForm } from "@/components/PinEntryForm";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Crown,
  Feather,
  Flame,
  Gamepad2,
  Layers,
  Radio,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Trung tâm Trò chơi Ngữ văn — Phòng chơi & Nhập mã PIN",
  description:
    "Chọn trực tiếp phòng chơi Ngữ văn đang mở hoặc nhập mã PIN 6 số để tham gia Đấu trường, Triệu phú, Ghép đôi, Điền thơ và tự ôn thi Flashcards.",
};

const GRADE_FILTERS = ["", "6", "7", "8", "9", "10", "11", "12"] as const;

const MODE_VISUALS: Record<
  string,
  { icon: typeof Gamepad2; badgeClass: string }
> = {
  CLASSIC: {
    icon: Gamepad2,
    badgeClass: "bg-[#8F2D22]/10 text-[#8F2D22] border-[#8F2D22]/20",
  },
  TEAM_BATTLE: {
    icon: Shield,
    badgeClass: "bg-[#244F44]/10 text-[#244F44] border-[#244F44]/20",
  },
  MILLIONAIRE: {
    icon: Crown,
    badgeClass: "bg-[#9A6B2F]/15 text-[#7C531E] border-[#9A6B2F]/25",
  },
  MATCH_CARDS: {
    icon: Trophy,
    badgeClass: "bg-amber-100/80 text-amber-900 border-amber-300/70",
  },
  POEM_FILL: {
    icon: Feather,
    badgeClass: "bg-emerald-100/80 text-emerald-900 border-emerald-300/70",
  },
};

export default async function PlayLobbyPage({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string }>;
}) {
  const { grade } = await searchParams;
  const activeGrade =
    grade && ["6", "7", "8", "9", "10", "11", "12"].includes(grade) ? grade : "";

  const [openRooms, publicFlashcardDecks] = await Promise.all([
    prisma.gameRoom.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
      take: 18,
      select: {
        id: true,
        pinCode: true,
        mode: true,
        title: true,
        secondsPerQuestion: true,
        configJson: true,
        quiz: {
          select: {
            title: true,
            targetGrade: true,
            questions: {
              where: { questionType: "MCQ" },
              select: {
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
        deck: {
          select: {
            title: true,
            targetGrade: true,
            itemsJson: true,
          },
        },
        _count: { select: { participants: true } },
      },
    }),
    prisma.gameDeck.findMany({
      where: {
        isPublic: true,
        deckType: "PAIR",
        ...(activeGrade ? { targetGrade: activeGrade } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        title: true,
        targetGrade: true,
        description: true,
        itemsJson: true,
      },
    }),
  ]);

  const openRoomCards = openRooms
    .map((room) => {
      let itemCount = 0;
      let itemUnit = "câu hỏi";
      let isPlayable = false;

      if (room.mode === "MATCH_CARDS") {
        itemUnit = "cặp thẻ";
        if (room.deck) {
          const availablePairs = parsePairDeckItems(room.deck.itemsJson).length;
          itemCount = parseMatchRoomPairCount(room.configJson, availablePairs);
          isPlayable =
            availablePairs >= MIN_PAIR_DECK_ITEMS &&
            itemCount >= MIN_PAIR_DECK_ITEMS;
        }
      } else if (room.mode === "POEM_FILL") {
        itemUnit = "câu thơ";
        if (room.deck) {
          itemCount = parsePoemFillDeckItems(room.deck.itemsJson).length;
          isPlayable = itemCount >= MIN_POEM_FILL_ITEMS;
        }
      } else if (room.quiz) {
        const mcqCount = filterPlayableMcqQuestions(room.quiz.questions).length;
        if (room.mode === "MILLIONAIRE") {
          itemCount = Math.min(MILLIONAIRE_MAX_QUESTIONS, mcqCount);
          isPlayable = mcqCount >= MILLIONAIRE_MIN_QUESTIONS;
        } else {
          itemCount = mcqCount;
          isPlayable = mcqCount > 0;
        }
      }

      const sourceTitle = room.quiz?.title ?? room.deck?.title ?? "";
      const targetGrade = room.quiz?.targetGrade || room.deck?.targetGrade || "";

      return {
        id: room.id,
        pinCode: room.pinCode,
        mode: room.mode,
        modeLabel: GAME_MODE_LABELS[room.mode] ?? room.mode,
        title: room.title,
        sourceTitle: sourceTitle && sourceTitle !== room.title ? sourceTitle : "",
        targetGrade,
        itemCount,
        itemUnit,
        secondsPerQuestion: room.secondsPerQuestion,
        participantCount: room._count.participants,
        isPlayable,
      };
    })
    .filter((room) => room.isPlayable);

  const deckCards = publicFlashcardDecks
    .map((d) => ({
      id: d.id,
      title: d.title,
      targetGrade: d.targetGrade,
      description: d.description,
      itemCount: parsePairDeckItems(d.itemsJson).length,
    }))
    .filter((d) => d.itemCount > 0);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Khung chính: Nhập mã PIN 6 số */}
        <section className="editorial-card mx-auto w-full max-w-2xl overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
          <div className="p-6 sm:p-9">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B8925A]/50 bg-[#FAF5EA] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#8F2D22]">
                <Sparkles className="h-3.5 w-3.5" />
                Trung tâm Trò chơi Ngữ văn
              </span>
              <h1 className="font-display mt-3 text-3xl font-bold text-[#1C1917] sm:text-4xl">
                Sẵn sàng chinh phục bảng vàng?
              </h1>
              <p className="mt-2 text-sm text-[#57534E]">
                Có mã PIN 6 chữ số do cô giáo chiếu trên lớp? Nhập ngay để vào chơi — hoặc chọn trực tiếp phòng đang mở ngay bên dưới.
              </p>
            </div>

            <PinEntryForm />

            <div className="mt-8 grid grid-cols-1 gap-2.5 border-t border-[#ECE3D3] pt-6 text-center sm:grid-cols-3">
              <div className="rounded-xl bg-[#FAF6EE] p-3">
                <Zap className="mx-auto h-5 w-5 text-[#8F2D22]" />
                <p className="mt-1.5 text-xs font-bold text-[#1C1917]">
                  Điểm tốc độ
                </p>
                <p className="mt-0.5 text-[11px] text-[#57534E]">
                  Trả lời càng nhanh, điểm càng cao
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF6EE] p-3">
                <Flame className="mx-auto h-5 w-5 text-[#9A6B2F]" />
                <p className="mt-1.5 text-xs font-bold text-[#1C1917]">
                  Chuỗi Streak
                </p>
                <p className="mt-0.5 text-[11px] text-[#57534E]">
                  Đúng liên tiếp nhận thưởng cộng dồn
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF6EE] p-3">
                <Shield className="mx-auto h-5 w-5 text-[#244F44]" />
                <p className="mt-1.5 text-xs font-bold text-[#1C1917]">
                  Đấu tổ đồng đội
                </p>
                <p className="mt-0.5 text-[11px] text-[#57534E]">
                  Chung sức đưa tổ lên Top 1
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Danh sách các phòng chơi đang mở sẵn — bấm vào chơi ngay */}
        <section
          aria-labelledby="open-rooms-heading"
          className="editorial-card rounded-3xl p-5 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8F2D22] text-white">
                <Radio className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="open-rooms-heading"
                  className="font-display text-lg font-bold text-[#1C1917] sm:text-xl"
                >
                  Phòng chơi đang mở
                </h2>
                <p className="text-xs text-[#57534E]">
                  Chọn một phòng bên dưới để vào thi ngay (không cần đăng nhập), hoặc nhập mã PIN ở khung trên.
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
              <span
                className={`h-2 w-2 rounded-full ${
                  openRoomCards.length > 0
                    ? "animate-pulse bg-emerald-500"
                    : "bg-[#A8A29E]"
                }`}
                aria-hidden="true"
              />
              {openRoomCards.length} phòng đang mở
            </span>
          </div>

          {openRoomCards.length > 0 ? (
            <div className="mt-4 divide-y divide-[#EFE7D8] overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#FFFDF9]">
              {openRoomCards.map((room) => {
                const visual = MODE_VISUALS[room.mode] ?? MODE_VISUALS.CLASSIC;
                const ModeIcon = visual.icon;
                return (
                  <Link
                    key={room.id}
                    href={`/choi/${room.pinCode}`}
                    className="group flex min-w-0 flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF6EE]/80 focus-visible:bg-[#FAF6EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8F2D22]/40 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display break-words text-sm font-bold leading-snug text-[#1C1917] group-hover:text-[#8F2D22] sm:text-base">
                          {room.title}
                        </h3>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${visual.badgeClass}`}
                        >
                          <ModeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {room.modeLabel}
                        </span>
                        {room.targetGrade && (
                          <span className="shrink-0 rounded-full bg-[#FAF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#8F2D22]">
                            Lớp {room.targetGrade}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#57534E]">
                        {room.sourceTitle && (
                          <span className="max-w-full truncate font-medium text-[#3A332C]">
                            {room.sourceTitle}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#244F44]" aria-hidden="true" />
                          {room.itemCount} {room.itemUnit}
                        </span>
                        {room.mode !== "MATCH_CARDS" && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#9A6B2F]" aria-hidden="true" />
                            {room.secondsPerQuestion}s/câu
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 shrink-0 text-[#8F2D22]" aria-hidden="true" />
                          {room.participantCount} lượt chơi
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 sm:flex-nowrap sm:justify-end">
                      <span className="rounded-lg border border-[#E8DEC8] bg-[#FAF5EA] px-2.5 py-1.5 font-mono text-xs font-bold tracking-wider text-[#1C1917] tabular-nums">
                        PIN {room.pinCode}
                      </span>
                      <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#8F2D22] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors group-hover:bg-[#732219]">
                        <span>Vào chơi</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-6 text-center">
              <p className="text-sm font-medium text-[#3A332C]">
                Hiện chưa có phòng chơi trực tiếp nào đang mở.
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Khi cô giáo mở phòng, em có thể bấm trực tiếp vào danh sách này hoặc nhập mã PIN 6 số ở khung trên — trong lúc chờ hãy tự luyện ở Trạm Bộ Thẻ bên dưới nhé.
              </p>
            </div>
          )}
        </section>

        {/* Giới thiệu các chế độ trò chơi hỗ trợ trên Trung tâm */}
        <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="editorial-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#8F2D22]/12 text-[#8F2D22]">
                <Gamepad2 className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Đang hoạt động
              </span>
            </div>
            <h2 className="font-display mt-3 text-base font-bold text-[#1C1917]">
              Đấu trường Cá nhân
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Trả lời nhanh qua mã PIN 6 số, tính điểm tốc độ + chuỗi Streak và leo Bục vinh danh Top 3.
            </p>
          </div>

          <div className="editorial-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#244F44]/12 text-[#244F44]">
                <Shield className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Mới ra mắt
              </span>
            </div>
            <h2 className="font-display mt-3 text-base font-bold text-[#1C1917]">
              Đấu tổ / Chia đội
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Chọn tổ khi vào mã PIN — xếp hạng công bằng theo điểm trung bình từng đội ngay trên màn chiếu.
            </p>
          </div>

          <div className="editorial-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9A6B2F]/15 text-[#9A6B2F]">
                <Trophy className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Đang hoạt động
              </span>
            </div>
            <h2 className="font-display mt-3 text-base font-bold text-[#1C1917]">
              Ghép đôi Thần tốc &amp; Flashcards
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Đua tốc độ ghép cặp tác phẩm – tác giả tính giây theo mã PIN 6 số và tự luyện 4 chế độ ôn thi ngay bên dưới.
            </p>
          </div>

          <div className="editorial-card rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#244F44]/12 text-[#244F44]">
                <Feather className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Mới ra mắt
              </span>
            </div>
            <h2 className="font-display mt-3 text-base font-bold text-[#1C1917]">
              Điền thơ / Nối vế câu văn
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Chạm ghép từ vào chỗ trống để hoàn thiện nguyên văn câu thơ, câu danh ngôn và đọc ghi chú cảm thụ ngay sau mỗi câu.
            </p>
          </div>

          <div className="editorial-card rounded-2xl p-4 sm:col-span-2 lg:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#9A6B2F]/15 text-[#9A6B2F]">
                <Crown className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Mới ra mắt
              </span>
            </div>
            <h2 className="font-display mt-3 text-base font-bold text-[#1C1917]">
              Ai là Triệu phú Văn học
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Ngồi ghế nóng leo thang 5–15 bậc điểm với Mốc an toàn và 3 quyền trợ giúp bảo vệ phía máy chủ: <strong>50:50</strong>, <strong>Hỏi cô AI</strong> (gợi ý tư duy không lộ đáp án) và <strong>Vượt câu an toàn</strong>.
            </p>
          </div>
        </section>

        {/* Khu tự ôn thi với Lật thẻ Flashcards */}
        <section className="editorial-card rounded-3xl p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#244F44] text-white">
                <Layers className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-[#1C1917] sm:text-xl">
                  Trạm Luyện Thi Bộ Thẻ — 4 Chế Độ Game Tự Luyện
                </h2>
                <p className="text-xs text-[#57534E]">
                  Lật thẻ 3D quẹt trái/phải • Sinh tồn 3 tim • Ghép đôi Kỷ lục • Phản xạ Đúng/Sai 45s (miễn phí, không cần mã PIN).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {GRADE_FILTERS.map((g) => {
                const isSelected = activeGrade === g;
                return (
                  <Link
                    key={g || "all"}
                    href={g ? `/choi?grade=${g}` : "/choi"}
                    className={`inline-flex min-h-[38px] items-center rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? "bg-[#8F2D22] text-white"
                        : "border border-[#E2D7C5] bg-[#FAF6EE] text-[#4A433C] hover:border-[#8F2D22]/40 hover:text-[#8F2D22]"
                    }`}
                  >
                    {g ? `Lớp ${g}` : "Tất cả"}
                  </Link>
                );
              })}
            </div>
          </div>

          {deckCards.length > 0 ? (
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {deckCards.map((deck) => (
                <Link
                  key={deck.id}
                  href={`/choi/the-nho/${deck.id}`}
                  className="group flex min-w-0 flex-col justify-between rounded-2xl border border-[#E5DCCB] bg-[#FFFDF9] p-4 transition-all hover:-translate-y-0.5 hover:border-[#244F44]/50 hover:shadow-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-[#244F44]">
                        <BookOpen className="h-3.5 w-3.5 shrink-0" />
                        {deck.itemCount} thẻ
                      </span>
                      {deck.targetGrade && (
                        <span className="rounded-full bg-[#FAF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#8F2D22]">
                          Lớp {deck.targetGrade}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display mt-2 break-words text-base font-bold text-[#1C1917] group-hover:text-[#8F2D22]">
                      {deck.title}
                    </h3>
                    {deck.description && (
                      <p className="mt-1 line-clamp-2 break-words text-xs text-[#57534E]">
                        {deck.description}
                      </p>
                    )}
                  </div>
                  <p className="mt-3 text-xs font-bold text-[#244F44] group-hover:text-[#8F2D22]">
                    Vào chơi 4 chế độ ôn thi →
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#D8CCB8] bg-[#FAF6EE] p-6 text-center">
              <p className="text-sm font-medium text-[#3A332C]">
                {activeGrade
                  ? `Chưa có bộ thẻ Flashcards nào cho Lớp ${activeGrade}.`
                  : "Kho thẻ Lật ôn nhanh đang được cô giáo chuẩn bị thêm."}
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Trong lúc chờ, em có thể nhập mã PIN 6 số ở khung trên để thi đấu cùng lớp hoặc xem{" "}
                <Link
                  href="/#tai-lieu-mien-phi"
                  className="font-semibold text-[#8F2D22] underline"
                >
                  Kho tài liệu miễn phí
                </Link>
                .
              </p>
            </div>
          )}
        </section>

        <div className="text-center">
          <Link
            href="/"
            className="text-xs font-semibold text-[#57534E] underline-offset-4 hover:text-[#8F2D22] hover:underline"
          >
            ← Quay về trang chủ
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
