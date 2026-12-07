import Link from "next/link";
import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/site-settings";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: `Chính sách bảo mật — ${settings.brandName}`,
    description: `Chính sách thu thập, bảo vệ và lưu trữ dữ liệu học sinh tại ${settings.brandName} (${settings.teacherName}).`,
  };
}

export default async function PrivacyPolicyPage() {
  const settings = await getSiteSettings();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#57534E] hover:text-[#8F2D22]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay về trang chủ</span>
        </Link>

        <article className="editorial-card mt-4 overflow-hidden rounded-3xl">
          <div className="h-1.5 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
          <div className="p-6 sm:p-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#B8925A]/50 bg-[#FAF5EA] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#8F2D22]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Chính sách bảo mật
            </div>

            <h1 className="font-display mt-3 text-3xl font-bold text-[#1C1917] sm:text-4xl">
              Chính sách Bảo mật Thông tin
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Áp dụng cho nền tảng học tập trực tuyến{" "}
              <strong>{settings.brandName}</strong> ({settings.teacherName}) • Cập nhật lần cuối: Tháng 12/2026.
            </p>

            <div className="prose-literary mt-8 space-y-6 text-[15px] leading-relaxed">
              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  1. Phạm vi thông tin chúng tôi thu thập
                </h2>
                <p>
                  Website phục vụ duy nhất mục đích giảng dạy, luyện tập và quản lý lớp học Ngữ văn của{" "}
                  <strong>{settings.teacherName}</strong>. Chúng tôi chỉ thu thập tối thiểu các dữ liệu cần thiết:
                </p>
                <ul>
                  <li>
                    <strong>Tài khoản học sinh nội bộ</strong> (do giáo viên cấp trực tiếp, không mở đăng ký công khai): Họ tên, tên đăng nhập, mật khẩu (được mã hóa một chiều bằng bcrypt), lớp học và tùy chọn email.
                  </li>
                  <li>
                    <strong>Dữ liệu học tập</strong>: Ghi chú bài giảng cá nhân, bài làm trắc nghiệm &amp; tự luận (văn bản, ảnh chụp hoặc tệp PDF bài làm), điểm số và nhận xét của giáo viên.
                  </li>
                  <li>
                    <strong>Thông tin đăng ký tư vấn</strong>: Họ tên phụ huynh/học sinh, số điện thoại liên hệ, khối lớp và ghi chú do người dùng chủ động gửi qua biểu mẫu tư vấn.
                  </li>
                  <li>
                    <strong>Chế độ Đấu trường Game (/choi)</strong>: Tên hiển thị (nickname), biểu tượng đại diện, tên đội (nếu có) và điểm số trong phòng chơi. Trình duyệt lưu một mã phiên tạm thời trong <code>localStorage</code> để khôi phục bài khi tải lại trang.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  2. Mục đích sử dụng dữ liệu
                </h2>
                <ul>
                  <li>Cung cấp bài giảng, giáo án, đề luyện tập đúng khối lớp và theo dõi tiến độ học tập của từng học sinh.</li>
                  <li>Chấm điểm tự động trắc nghiệm, hỗ trợ giáo viên chấm chữa bài tự luận chi tiết và phản hồi kết quả học tập cho học sinh, phụ huynh.</li>
                  <li>Liên hệ tư vấn xếp lớp học theo yêu cầu trực tiếp của phụ huynh/học sinh.</li>
                </ul>
                <p>
                  <strong>Cam kết:</strong> Chúng tôi tuyệt đối <strong>không bán, cho thuê hoặc chia sẻ</strong> thông tin cá nhân của học sinh và phụ huynh cho bên thứ ba vì mục đích quảng cáo hay thương mại. Website hiện cũng <strong>không thu thập hay lưu trữ</strong> thông tin thẻ ngân hàng / thẻ tín dụng.
                </p>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  3. Hạ tầng lưu trữ &amp; Biện pháp bảo vệ
                </h2>
                <ul>
                  <li>Toàn bộ kết nối tới website được mã hóa bằng chứng chỉ <strong>HTTPS (SSL/TLS)</strong>.</li>
                  <li>Dữ liệu tài khoản và kết quả học tập được lưu trữ trên cơ sở dữ liệu PostgreSQL (Supabase) với kết nối mã hóa; tệp bài làm tự luận (PDF) được lưu trên Google Drive quản trị riêng của giáo viên.</li>
                  <li>Hệ thống phân quyền chặt chẽ phía máy chủ (RBAC) giữa Khách, Học sinh và Giáo viên — học sinh chỉ xem được bài làm, ghi chú và tài liệu thuộc đúng lớp của mình.</li>
                  <li>Cookie phiên đăng nhập được bảo vệ chống truy cập trái phép (<code>HttpOnly</code>) để duy trì trạng thái đăng nhập an toàn.</li>
                </ul>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  4. Quyền của Học sinh &amp; Phụ huynh
                </h2>
                <p>
                  Học sinh và phụ huynh có quyền yêu cầu giáo viên xem lại, cập nhật thông tin cá nhân, đổi mật khẩu hoặc yêu cầu xóa tài khoản và dữ liệu bài làm khi kết thúc khóa học.
                </p>
              </section>

              <section className="rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-5">
                <h2 className="font-display !mt-0 flex items-center gap-2 text-lg font-bold text-[#1C1917]">
                  <Lock className="h-4 w-4 text-[#8F2D22]" />
                  5. Thông tin liên hệ về quyền riêng tư
                </h2>
                <p className="mb-0 text-sm text-[#3A332C]">
                  Mọi thắc mắc hoặc yêu cầu liên quan đến dữ liệu cá nhân, vui lòng liên hệ trực tiếp{" "}
                  <strong>{settings.teacherName}</strong> qua điện thoại/Zalo:{" "}
                  <strong>{settings.teacherPhone}</strong> hoặc email:{" "}
                  <strong>{settings.teacherEmail}</strong> ({settings.teacherLocation}).
                </p>
              </section>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE3D3] pt-5 text-sm">
              <Link
                href="/dieu-khoan-su-dung"
                className="font-semibold text-[#8F2D22] hover:underline"
              >
                Xem Điều khoản sử dụng →
              </Link>
              <Link href="/" className="text-[#57534E] hover:text-[#1C1917]">
                Trang chủ
              </Link>
            </div>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
