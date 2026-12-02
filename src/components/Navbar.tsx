import Link from "next/link";
import { auth, signOut } from "@/auth";
import { getSiteSettings } from "@/lib/site-settings";
import { BookOpen, GraduationCap, LayoutDashboard, LogIn, LogOut, ShieldCheck } from "lucide-react";

export async function Navbar() {
  const [session, settings] = await Promise.all([auth(), getSiteSettings()]);
  const user = session?.user;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8E1D5] bg-[#FAF7F2]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#9B3B2E] text-white shadow-sm transition-transform group-hover:scale-105">
            <BookOpen className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="font-literary block text-base font-bold text-[#1F2421] sm:text-lg">
              {settings.brandName}
            </span>
            <span className="block text-xs text-[#6B635B]">
              {settings.teacherName}
            </span>
          </div>
        </Link>

        <nav aria-label="Điều hướng chính" className="hidden items-center gap-6 text-sm font-medium text-[#3A332C] md:flex">
          <Link href="/#gioi-thieu" className="hover:text-[#9B3B2E] transition-colors">
            Giới thiệu
          </Link>
          <Link href="/#lich-hoc" className="hover:text-[#9B3B2E] transition-colors">
            Lịch học
          </Link>
          <Link href="/tai-lieu-mien-phi" className="hover:text-[#9B3B2E] transition-colors">
            Tài liệu miễn phí
          </Link>
          <Link href="/#tu-van" className="hover:text-[#9B3B2E] transition-colors">
            Đăng ký tư vấn
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/tai-lieu-mien-phi"
            className="rounded-lg px-2.5 py-2 text-xs font-medium text-[#3A332C] hover:bg-[#F3ECE1] md:hidden"
          >
            Tài liệu
          </Link>

          {user ? (
            <>
              <Link
                href="/lop-hoc"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2F5D50] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#244A3F] transition-colors sm:text-sm"
              >
                <GraduationCap className="h-4 w-4" />
                <span>Lớp học</span>
              </Link>
              {user.role === "TEACHER" && (
                <Link
                  href="/quan-tri"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9B3B2E] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#7F2E23] transition-colors sm:text-sm"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span className="hidden sm:inline">Quản trị</span>
                </Link>
              )}
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button
                  type="submit"
                  title="Đăng xuất"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D8CEC0] bg-white px-2.5 py-2 text-xs font-medium text-[#544C44] hover:bg-[#F3ECE1] transition-colors sm:text-sm"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden lg:inline">Đăng xuất</span>
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/dang-nhap"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#9B3B2E] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#7F2E23] transition-colors"
            >
              <LogIn className="h-4 w-4" />
              <span>Đăng nhập</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function TeacherBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#9B3B2E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#9B3B2E]">
      <LayoutDashboard className="h-3.5 w-3.5" />
      Giáo viên
    </span>
  );
}
