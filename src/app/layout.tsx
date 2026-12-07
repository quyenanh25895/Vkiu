import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { getSiteSettings } from "@/lib/site-settings";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: `${settings.brandName} — ${settings.teacherName}`,
    description: `Website học tập trực tuyến môn Ngữ văn cùng ${settings.teacherName}: bài giảng chuyên sâu, kho giáo án Google Drive và hệ thống luyện tập Đọc hiểu – Tự luận – Trắc nghiệm.`,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Lora:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Merriweather:ital,wght@0,400;0,700;1,400;1,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen flex flex-col antialiased selection:bg-[#8F2D22]/15 selection:text-[#1C1917]"
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}
