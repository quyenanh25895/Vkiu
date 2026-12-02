import Link from "next/link";
import { getSiteSettings } from "@/lib/site-settings";
import { BookOpen, Mail, MapPin, Phone } from "lucide-react";

export async function Footer() {
  const settings = await getSiteSettings();

  return (
    <footer className="mt-auto border-t border-[#E8E1D5] bg-[#1F2421] text-[#E6DFD5]">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#9B3B2E] text-white">
              <BookOpen className="h-5 w-5" />
            </span>
            <span className="font-literary text-lg font-bold text-white">
              {settings.brandName} — {settings.teacherName}
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#B9B0A4]">
            Nền tảng học tập trực tuyến dành riêng cho học sinh lớp học thêm Ngữ văn.
            Kết hợp giảng dạy trực tiếp, video bài giảng, giáo án chọn lọc và bài tập Đọc hiểu – Tự luận – Trắc nghiệm.
          </p>
        </div>

        <div>
          <h3 className="font-literary text-base font-semibold text-white">Điều hướng nhanh</h3>
          <ul className="mt-3 space-y-2 text-sm text-[#B9B0A4]">
            <li>
              <Link href="/" className="hover:text-white transition-colors">
                Trang chủ & Giới thiệu
              </Link>
            </li>
            <li>
              <Link href="/tai-lieu-mien-phi" className="hover:text-white transition-colors">
                Kho tài liệu & Đề thi thử miễn phí
              </Link>
            </li>
            <li>
              <Link href="/lop-hoc" className="hover:text-white transition-colors">
                Khu vực học tập nội bộ
              </Link>
            </li>
            <li>
              <Link href="/dang-nhap" className="hover:text-white transition-colors">
                Đăng nhập tài khoản học sinh
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-literary text-base font-semibold text-white">Liên hệ đăng ký học</h3>
          <ul className="mt-3 space-y-2.5 text-sm text-[#B9B0A4]">
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#D97A6C]" />
              <span>{settings.teacherPhone} (Zalo / Điện thoại)</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#D97A6C]" />
              <span>{settings.teacherEmail}</span>
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#D97A6C]" />
              <span>{settings.teacherLocation}</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-[#9C9489]">
        © {new Date().getFullYear()} {settings.brandName} — {settings.teacherName}. Hệ thống học tập trực tuyến cá nhân.
      </div>
    </footer>
  );
}
