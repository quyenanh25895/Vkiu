import { cache } from "react";
import { prisma } from "@/lib/prisma";

export interface SiteSettings {
  brandName: string;
  teacherName: string;
  teacherTitle: string;
  teacherPhone: string;
  teacherEmail: string;
  teacherLocation: string;
  teacherQuote: string;
  showDemoCredentials: boolean;
  dmcaBadgeUrl: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: "Lớp Ngữ Văn",
  teacherName: "Giáo viên Ngữ văn",
  teacherTitle: "Giáo viên Ngữ văn THCS & THPT",
  teacherPhone: "0912 345 678",
  teacherEmail: "giaovien@lopnguvan.vn",
  teacherLocation: "Lớp học nhóm nhỏ (10–15 học sinh/ca)",
  teacherQuote:
    "Văn chương không phải những trang chữ thuộc lòng, mà là cách ta gọi tên cảm xúc và suy nghĩ của chính mình một cách mạch lạc nhất.",
  showDemoCredentials: false,
  dmcaBadgeUrl: "",
};

export function normalizeDmcaBadgeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();
    const isValidDmcaHost = host === "dmca.com" || host === "www.dmca.com";
    const isValidBadgePath =
      pathLower.startsWith("/protection/status") || pathLower.startsWith("/r/");
    if (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port &&
      isValidDmcaHost &&
      isValidBadgePath
    ) {
      const normalized = parsed.toString();
      return normalized.length <= 500 ? normalized : "";
    }
  } catch {
    // URL không hợp lệ
  }
  return "";
}

const SETTING_KEYS = [
  "SITE_BRAND_NAME",
  "TEACHER_NAME",
  "TEACHER_TITLE",
  "TEACHER_PHONE",
  "TEACHER_EMAIL",
  "TEACHER_LOCATION",
  "TEACHER_QUOTE",
  "SHOW_DEMO_CREDENTIALS",
  "DMCA_BADGE_URL",
] as const;

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const rows = await prisma.appSetting.findMany({
      where: { key: { in: [...SETTING_KEYS] } },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    return {
      brandName: map.get("SITE_BRAND_NAME") || DEFAULT_SITE_SETTINGS.brandName,
      teacherName: map.get("TEACHER_NAME") || DEFAULT_SITE_SETTINGS.teacherName,
      teacherTitle: map.get("TEACHER_TITLE") || DEFAULT_SITE_SETTINGS.teacherTitle,
      teacherPhone: map.get("TEACHER_PHONE") || DEFAULT_SITE_SETTINGS.teacherPhone,
      teacherEmail: map.get("TEACHER_EMAIL") || DEFAULT_SITE_SETTINGS.teacherEmail,
      teacherLocation:
        map.get("TEACHER_LOCATION") || DEFAULT_SITE_SETTINGS.teacherLocation,
      teacherQuote: map.get("TEACHER_QUOTE") || DEFAULT_SITE_SETTINGS.teacherQuote,
      showDemoCredentials: map.get("SHOW_DEMO_CREDENTIALS") === "true",
      dmcaBadgeUrl: normalizeDmcaBadgeUrl(map.get("DMCA_BADGE_URL") ?? ""),
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
});
