import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveApiUser } from "@/lib/auth-guard";
import { parsePairDeckItems } from "@/lib/game-deck";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FlashcardStudyDeck } from "@/components/FlashcardStudyDeck";
import { BookOpen } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ deckId: string }>;
}): Promise<Metadata> {
  const { deckId } = await params;
  const deck = await prisma.gameDeck.findUnique({
    where: { id: deckId },
    select: { title: true, description: true, targetGrade: true, isPublic: true },
  });
  if (!deck || !deck.isPublic) {
    return { title: "Lật thẻ ôn thi Ngữ văn" };
  }
  return {
    title: `${deck.title} — Lật thẻ Flashcards`,
    description:
      deck.description ||
      `Ôn tập nhanh ${deck.title}${deck.targetGrade ? ` (Ngữ văn Lớp ${deck.targetGrade})` : ""} bằng thẻ ghi nhớ 2 mặt.`,
  };
}

export default async function FlashcardDeckPage({
  params,
}: {
  params: Promise<{ deckId: string }>;
}) {
  const { deckId } = await params;

  const deck = await prisma.gameDeck.findUnique({
    where: { id: deckId },
    select: {
      id: true,
      title: true,
      deckType: true,
      targetGrade: true,
      description: true,
      itemsJson: true,
      isPublic: true,
    },
  });

  if (!deck || deck.deckType !== "PAIR") {
    notFound();
  }

  // Bảo vệ quyền xem: bộ thẻ nội bộ chỉ giáo viên được xem trước
  if (!deck.isPublic) {
    const user = await getActiveApiUser();
    if (!user || user.role !== "TEACHER") {
      notFound();
    }
  }

  const items = parsePairDeckItems(deck.itemsJson);
  if (items.length === 0) {
    notFound();
  }

  const relatedDecks = await prisma.gameDeck.findMany({
    where: {
      isPublic: true,
      deckType: "PAIR",
      id: { not: deck.id },
    },
    orderBy: { createdAt: "desc" },
    take: 3,
    select: {
      id: true,
      title: true,
      targetGrade: true,
      itemsJson: true,
    },
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-9">
        <FlashcardStudyDeck
          key={deck.id}
          deckId={deck.id}
          title={deck.title}
          targetGrade={deck.targetGrade}
          description={deck.description}
          isPublic={deck.isPublic}
          items={items}
        />

        {relatedDecks.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-[#1C1917]">
              Bộ thẻ Flashcards khác
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {relatedDecks.map((rd) => {
                const count = parsePairDeckItems(rd.itemsJson).length;
                return (
                  <Link
                    key={rd.id}
                    href={`/choi/the-nho/${rd.id}`}
                    className="editorial-card editorial-card-hover flex min-w-0 flex-col justify-between rounded-2xl p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-bold text-[#244F44]">
                        <BookOpen className="h-3.5 w-3.5" />
                        {count} thẻ
                      </span>
                      {rd.targetGrade && (
                        <span className="rounded-full bg-[#FAF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#8F2D22]">
                          Lớp {rd.targetGrade}
                        </span>
                      )}
                    </div>
                    <p className="font-display mt-2 break-words text-sm font-bold text-[#1C1917]">
                      {rd.title}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
