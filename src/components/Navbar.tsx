import Link from "next/link";
import { auth, signOut } from "@/auth";
import { getSiteSettings } from "@/lib/site-settings";
import { BookOpen, GraduationCap, LayoutDashboard, LogIn, LogOut, ShieldCheck } from "lucide-react";

export async function Navbar() {
  const [session, settings] = await Promise.all([auth(), getSiteSettings()]);
  const user = session?.user;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DCCB] bg-[#FAF6EE]/95 backdrop-blur-md">
      {/* Đường viền chỉ vàng - son cổ điển trên cùng */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />

      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#8F2D22] text-[#FFFDF9] shadow-xs ring-1 ring-[#B8925A]/60 transition-transform duration-200 group-hover:scale-[1.03]">
            <BookOpen className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="font-display block text-xl font-bold tracking-tight text-[#1C1917] sm:text-2xl">
              {settings.brandName}
            </span>
            <span className="block text-[11px] font-medium tracking-wide text-[#57534E]">
              {settings.teacherName}
            </span>
          </div>
        </Link>

        <nav
          aria-label="Điều hướng chính"
          className="hidden items-center gap-7 text-sm font-medium text-[#3A332C] md:flex"
        >
          <Link
            href="/#gioi-thieu"
            className="py-1 underline-offset-8 hover:text-[#8F2D22] hover:underline decoration-[#B8925A] transition-colors"
          >
            Giới thiệu
          </Link>
          <Link
            href="/#lich-hoc"
            className="py-1 underline-offset-8 hover:text-[#8F2D22] hover:underline decoration-[#B8925A] transition-colors"
          >
            Lịch học
          </Link>
          <Link
            href="/#tai-lieu-mien-phi"
            className="py-1 underline-offset-8 hover:text-[#8F2D22] hover:underline decoration-[#B8925A] transition-colors"
          >
            Tài liệu miễn phí
          </Link>
          <Link
            href="/#tu-van"
            className="py-1 underline-offset-8 hover:text-[#8F2D22] hover:underline decoration-[#B8925A] transition-colors"
          >
            Đăng ký tư vấn
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <Link
            href="/#tai-lieu-mien-phi"
            className="inline-flex min-h-[40px] items-center rounded-lg px-2.5 text-xs font-semibold text-[#3A332C] hover:bg-[#EFE6D7] md:hidden"
          >
            Tài liệu
          </Link>

          {user ? (
            <>
              <Link
                href="/lop-hoc"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#244F44] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1B3D34] transition-colors sm:text-sm"
              >
                <GraduationCap className="h-4 w-4" />
                <span>Lớp học</span>
              </Link>
              {user.role === "TEACHER" && (
                <Link
                  href="/quan-tri"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#8F2D22] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#732219] transition-colors sm:text-sm"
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
                  aria-label="Đăng xuất"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-3 py-2 text-xs font-semibold text-[#4A433C] hover:bg-[#F1E9DA] transition-colors sm:text-sm"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden lg:inline">Đăng xuất</span>
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/dang-nhap"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#8F2D22] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#732219] transition-colors"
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
    <span className="inline-flex items-center gap-1 rounded-full border border-[#8F2D22]/25 bg-[#8F2D22]/10 px-2.5 py-0.5 text-xs font-semibold text-[#8F2D22]">
      <LayoutDashboard className="h-3.5 w-3.5" />
      Giáo viên
    </span>
  );
}
