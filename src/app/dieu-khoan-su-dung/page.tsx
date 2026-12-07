import Link from "next/link";
import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/site-settings";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ArrowLeft, BookCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: `Điều khoản sử dụng — ${settings.brandName}`,
    description: `Quy định sử dụng nền tảng học tập trực tuyến, quyền sở hữu học liệu và nguyên tắc làm bài tại ${settings.brandName}.`,
  };
}

export default async function TermsOfServicePage() {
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
              <BookCheck className="h-3.5 w-3.5" />
              Điều khoản sử dụng
            </div>

            <h1 className="font-display mt-3 text-3xl font-bold text-[#1C1917] sm:text-4xl">
              Điều khoản Sử dụng Nền tảng
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Áp dụng cho học sinh, phụ huynh và khách truy cập{" "}
              <strong>{settings.brandName}</strong> ({settings.teacherName}) • Cập nhật lần cuối: Tháng 12/2026.
            </p>

            <div className="prose-literary mt-8 space-y-6 text-[15px] leading-relaxed">
              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  1. Phạm vi hoạt động của website
                </h2>
                <p>
                  <strong>{settings.brandName}</strong> là không gian học tập điện tử cá nhân hỗ trợ học sinh xem bài giảng, tải tài liệu, làm bài luyện tập và tham gia trò chơi ôn tập Ngữ văn. Website <strong>không phải mạng xã hội</strong> và không cung cấp diễn đàn đăng bài công khai giữa người dùng.
                </p>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  2. Quy định về tài khoản học sinh
                </h2>
                <ul>
                  <li>Tài khoản khu vực <code>/lop-hoc</code> do giáo viên cấp riêng cho từng học sinh đang theo học; mỗi học sinh có trách nhiệm bảo mật mật khẩu và không chia sẻ tài khoản cho người ngoài lớp.</li>
                  <li>Giáo viên có quyền tạm khóa hoặc thu hồi tài khoản nếu phát hiện hành vi chia sẻ học liệu nội bộ trái phép hoặc gây ảnh hưởng đến hệ thống.</li>
                </ul>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  3. Quyền sở hữu trí tuệ &amp; Bản quyền học liệu
                </h2>
                <p>
                  Toàn bộ giáo án, tài liệu PDF, đề kiểm tra, hệ thống câu hỏi trắc nghiệm, barem hướng dẫn chấm và bài giảng video trên website thuộc quyền biên soạn của{" "}
                  <strong>{settings.teacherName}</strong> (trừ các ngữ liệu tác phẩm văn học trích dẫn phục vụ giảng dạy).
                </p>
                <ul>
                  <li>Học sinh được phép tải và in tài liệu phục vụ mục đích <strong>tự học cá nhân</strong>.</li>
                  <li>Nghiêm cấm sao chép, phân phối lại, đăng tải công khai lên nền tảng khác hoặc khai thác thương mại khi chưa có sự đồng ý bằng văn bản của giáo viên.</li>
                </ul>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  4. Quy tắc trung thực &amp; Hành vi bị nghiêm cấm
                </h2>
                <ul>
                  <li>Khi tham gia làm bài kiểm tra (<code>/lop-hoc</code>) hoặc Đấu trường Game (<code>/choi</code>), người dùng cam kết sử dụng tên hiển thị văn minh, không dùng ngôn từ phản cảm.</li>
                  <li>Nghiêm cấm mọi hành vi can thiệp kỹ thuật, gửi yêu cầu tự động (spam/bot), khai thác lỗ hổng API hoặc gian lận thời gian làm bài. Hệ thống áp dụng cơ chế giới hạn tần suất (Rate Limiting) và chấm điểm hoàn toàn phía máy chủ.</li>
                </ul>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold text-[#1C1917]">
                  5. Trách nhiệm vận hành &amp; Thay đổi điều khoản
                </h2>
                <p>
                  Chúng tôi luôn nỗ lực duy trì hệ thống ổn định, sao lưu dữ liệu và tự động lưu tạm bài làm trong quá trình học sinh thao tác. Tuy nhiên, trong các tình huống bất khả kháng từ đường truyền mạng hoặc nhà cung cấp hạ tầng, học sinh vui lòng thông báo ngay cho giáo viên để được hỗ trợ kịp thời.
                </p>
                <p>
                  Điều khoản này có thể được cập nhật khi nền tảng bổ sung tính năng mới. Mọi góp ý hoặc yêu cầu hỗ trợ, vui lòng liên hệ{" "}
                  <strong>{settings.teacherName}</strong> qua điện thoại/Zalo{" "}
                  <strong>{settings.teacherPhone}</strong> hoặc email{" "}
                  <strong>{settings.teacherEmail}</strong>.
                </p>
              </section>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE3D3] pt-5 text-sm">
              <Link
                href="/chinh-sach-bao-mat"
                className="font-semibold text-[#8F2D22] hover:underline"
              >
                ← Xem Chính sách bảo mật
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
