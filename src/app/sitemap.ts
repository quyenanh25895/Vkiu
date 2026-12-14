import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

export const revalidate = 3600;

function getBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.AUTH_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "");
  return raw ? raw.replace(/\/+$/, "") : "https://quizznv.vercel.app";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${baseUrl}/choi`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/tai-lieu-mien-phi`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/chinh-sach-bao-mat`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/dieu-khoan-su-dung`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  // Bổ sung các bộ thẻ Flashcards công khai vào sitemap (an toàn khi build offline không có DB)
  try {
    const publicDecks = await prisma.gameDeck.findMany({
      where: { isPublic: true, deckType: "PAIR" },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });

    const deckEntries: MetadataRoute.Sitemap = publicDecks.map((d) => ({
      url: `${baseUrl}/choi/the-nho/${d.id}`,
      lastModified: d.updatedAt,
      changeFrequency: "monthly",
      priority: 0.7,
    }));

    return [...staticEntries, ...deckEntries];
  } catch {
    return staticEntries;
  }
}
