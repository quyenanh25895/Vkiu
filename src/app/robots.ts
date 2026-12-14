import type { MetadataRoute } from "next";

function getBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.AUTH_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "");
  return raw ? raw.replace(/\/+$/, "") : "https://quizznv.vercel.app";
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/choi",
          "/tai-lieu-mien-phi",
          "/chinh-sach-bao-mat",
          "/dieu-khoan-su-dung",
        ],
        disallow: ["/quan-tri", "/lop-hoc", "/api", "/dang-nhap"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
