import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { parsePairDeckItems } from "@/lib/game-deck";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { PinEntryForm } from "@/components/PinEntryForm";
import {
  BookOpen,
  Crown,
  Feather,
  Flame,
  Gamepad2,
  Layers,
  Shield,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Trung tâm Trò chơi Ngữ văn — Nhập mã PIN",
  description:
    "Tham gia đấu trường trắc nghiệm Ngữ văn trực tuyến theo mã PIN 6 số (Cá nhân & Đấu tổ) và tự ôn thi bằng thẻ ghi nhớ.",
};

const GRADE_FILTERS = ["", "6", "7", "8", "9", "10", "11", "12"] as const;

export default async function PlayLobbyPage({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string }>;
}) {
  const { grade } = await searchParams;
  const activeGrade =
    grade && ["6", "7", "8", "9", "10", "11", "12"].includes(grade) ? grade : "";

  const publicFlashcardDecks = await prisma.gameDeck.findMany({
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
  });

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
                Nhập mã PIN 6 chữ số do giáo viên chiếu trên lớp — hệ thống tự nhận diện chế độ{" "}
                <strong>Đấu trường Cá nhân</strong>, <strong>Đấu tổ</strong>,{" "}
                <strong>Ghép đôi Thần tốc</strong>, <strong>Điền thơ / Nối vế</strong> hay{" "}
                <strong>Ai là Triệu phú Văn học</strong>.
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
            <div className="flex items-center gap-2.5">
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
