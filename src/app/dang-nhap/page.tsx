import { Suspense } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { LoginForm } from "@/components/LoginForm";
import { getSiteSettings } from "@/lib/site-settings";
import { BookOpen } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const settings = await getSiteSettings();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 sm:py-16">
        <div className="bookplate-frame rounded-3xl p-5 sm:p-9">
          <div className="text-center">
            <span className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#8F2D22] text-[#FFFDF9] shadow-sm ring-1 ring-[#B8925A]/50">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8F2D22]">
              Cổng Học Viên Nội Bộ
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-bold tracking-tight text-[#1C1917]">
              Đăng nhập {settings.brandName}
            </h1>
            <div className="editorial-divider mx-auto my-3 max-w-[140px]">
              <span className="text-xs" aria-hidden="true">✦</span>
            </div>
            <p className="text-sm leading-relaxed text-[#57534E]">
              Sử dụng tài khoản do giáo viên cấp để xem bài giảng, tải giáo án và làm bài tập.
            </p>
          </div>

          <div className="mt-6">
            <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-[#F1E9DA]" />}>
              <LoginForm />
            </Suspense>
          </div>

          {settings.showDemoCredentials && (
            <div className="mt-6 rounded-2xl border border-[#E5DCCB] bg-[#F7F1E5] p-4 text-xs leading-relaxed text-[#44403C]">
              <p className="font-semibold text-[#1C1917]">Tài khoản trải nghiệm mẫu:</p>
              <p className="mt-1.5">
                • Giáo viên: <code className="rounded border border-[#E5DCCB] bg-[#FFFDF9] px-1.5 py-0.5 font-mono text-[#1C1917]">giaovien</code> /{" "}
                <code className="rounded border border-[#E5DCCB] bg-[#FFFDF9] px-1.5 py-0.5 font-mono text-[#1C1917]">admin123</code>
              </p>
              <p className="mt-1.5">
                • Học sinh: <code className="rounded border border-[#E5DCCB] bg-[#FFFDF9] px-1.5 py-0.5 font-mono text-[#1C1917]">hocsinh1</code> /{" "}
                <code className="rounded border border-[#E5DCCB] bg-[#FFFDF9] px-1.5 py-0.5 font-mono text-[#1C1917]">123456</code>
              </p>
            </div>
          )}

          <p className="mt-6 text-center text-xs leading-relaxed text-[#57534E]">
            Quên mật khẩu? Nhắn giáo viên đặt lại hoặc{" "}
            <Link href="/#tu-van" className="font-semibold text-[#8F2D22] hover:underline">
              đăng ký tư vấn lớp học
            </Link>
            .
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
