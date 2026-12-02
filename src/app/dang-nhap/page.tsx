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

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="rounded-3xl border border-[#E8E1D5] bg-white p-7 shadow-sm sm:p-8">
          <div className="text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9B3B2E] text-white">
              <BookOpen className="h-6 w-6" />
            </span>
            <h1 className="font-literary mt-4 text-2xl font-bold text-[#1F2421]">
              Đăng nhập {settings.brandName}
            </h1>
            <p className="mt-1.5 text-sm text-[#6B635B]">
              Sử dụng tài khoản do giáo viên cấp để xem bài giảng, tải giáo án và làm bài tập.
            </p>
          </div>

          <div className="mt-6">
            <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-[#F3ECE1]" />}>
              <LoginForm />
            </Suspense>
          </div>

          {settings.showDemoCredentials && (
            <div className="mt-6 rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] p-3.5 text-xs text-[#544C44]">
              <p className="font-semibold text-[#1F2421]">Tài khoản trải nghiệm mẫu:</p>
              <p className="mt-1">
                • Giáo viên: <code className="rounded bg-white px-1.5 py-0.5 font-mono">giaovien</code> /{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono">admin123</code>
              </p>
              <p className="mt-1">
                • Học sinh: <code className="rounded bg-white px-1.5 py-0.5 font-mono">hocsinh1</code> /{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono">123456</code>
              </p>
            </div>
          )}

          <p className="mt-5 text-center text-xs text-[#6B635B]">
            Quên mật khẩu? Nhắn giáo viên đặt lại hoặc{" "}
            <Link href="/#tu-van" className="font-semibold text-[#9B3B2E] hover:underline">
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
