import Link from "next/link";
import { getSiteSettings } from "@/lib/site-settings";
import { BookOpen, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";

export async function Footer() {
  const settings = await getSiteSettings();

  return (
    <footer className="mt-auto border-t-2 border-[#B8925A]/50 bg-[#1A1714] text-[#E6DFD5]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8F2D22] text-white ring-1 ring-[#B8925A]/50">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="font-display block break-words text-xl font-bold text-[#FFFDF9]">
                {settings.brandName}
              </span>
              <span className="block break-words text-xs text-[#C6BBA9]">{settings.teacherName}</span>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[#C2B7A7]">
            Không gian học tập trực tuyến dành riêng cho học sinh lớp Ngữ văn.
            Gìn giữ chiều sâu cảm thụ văn chương kết hợp giáo án chọn lọc và luyện đề hiện đại.
          </p>
        </div>

        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold tracking-wide text-[#FFFDF9]">
            Mục lục trang
          </h3>
          <div className="mt-1.5 h-px w-10 bg-[#B8925A]/70" />
          <ul className="mt-4 space-y-2.5 text-sm text-[#C2B7A7]">
            <li>
              <Link href="/" className="hover:text-[#FFFDF9] transition-colors">
                Trang chủ & Giới thiệu
              </Link>
            </li>
            <li>
              <Link href="/#tai-lieu-mien-phi" className="hover:text-[#FFFDF9] transition-colors">
                Kho tài liệu & Đề thi thử miễn phí
              </Link>
            </li>
            <li>
              <Link href="/choi" className="hover:text-[#FFFDF9] transition-colors">
                Đấu trường Trắc nghiệm (Chơi Game)
              </Link>
            </li>
            <li>
              <Link href="/lop-hoc" className="hover:text-[#FFFDF9] transition-colors">
                Bàn học trực tuyến nội bộ
              </Link>
            </li>
            <li>
              <Link href="/dang-nhap" className="hover:text-[#FFFDF9] transition-colors">
                Đăng nhập tài khoản học sinh
              </Link>
            </li>
          </ul>
        </div>

        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold tracking-wide text-[#FFFDF9]">
            Liên hệ đăng ký học
          </h3>
          <div className="mt-1.5 h-px w-10 bg-[#B8925A]/70" />
          <ul className="mt-4 space-y-3 text-sm text-[#C2B7A7]">
            <li className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-[#D4A96A]" />
              <span className="min-w-0 break-words">{settings.teacherPhone} (Zalo / Điện thoại)</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-[#D4A96A]" />
              <span className="min-w-0 break-all">{settings.teacherEmail}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-[#D4A96A]" />
              <span className="min-w-0 break-words">{settings.teacherLocation}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 text-center text-xs text-[#A59A8B]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <p>
            <span className="text-[#B8925A]">✦</span> © {new Date().getFullYear()}{" "}
            {settings.brandName} — {settings.teacherName}. Bảo lưu mọi quyền.{" "}
            <span className="text-[#B8925A]">✦</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/chinh-sach-bao-mat"
              className="hover:text-[#FFFDF9] transition-colors"
            >
              Chính sách bảo mật
            </Link>
            <span aria-hidden="true" className="text-white/25">•</span>
            <Link
              href="/dieu-khoan-su-dung"
              className="hover:text-[#FFFDF9] transition-colors"
            >
              Điều khoản sử dụng
            </Link>
            {settings.dmcaBadgeUrl && (
              <>
                <span aria-hidden="true" className="text-white/25">•</span>
                <a
                  href={settings.dmcaBadgeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="DMCA.com Protection Status"
                  className="inline-flex items-center gap-1 rounded-full border border-[#B8925A]/50 bg-[#B8925A]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#E8C991] transition-colors hover:bg-[#B8925A]/25 hover:text-[#FFFDF9]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  DMCA Protected
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
