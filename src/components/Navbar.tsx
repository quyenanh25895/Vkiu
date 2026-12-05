import Link from "next/link";
import { auth, signOut } from "@/auth";
import { getSiteSettings } from "@/lib/site-settings";
import {
  BookOpen,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  LogIn,
  LogOut,
  ShieldCheck,
} from "lucide-react";

export async function Navbar() {
  const [session, settings] = await Promise.all([auth(), getSiteSettings()]);
  const user = session?.user;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DCCB] bg-[#FAF6EE]/95 backdrop-blur-md">
      {/* Đường viền chỉ vàng - son cổ điển trên cùng */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-3 sm:px-6">
        <Link href="/" className="group flex min-w-0 items-center gap-2.5 sm:gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#8F2D22] text-[#FFFDF9] shadow-xs ring-1 ring-[#B8925A]/60 transition-transform duration-200 group-hover:scale-[1.03] sm:h-11 sm:w-11">
            <BookOpen className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <span className="font-display block max-w-[165px] truncate whitespace-nowrap text-base font-bold tracking-tight text-[#1C1917] sm:max-w-[200px] sm:text-xl xl:max-w-[230px]">
              {settings.brandName}
            </span>
            <span className="hidden max-w-[170px] truncate whitespace-nowrap text-[11px] font-medium tracking-wide text-[#57534E] sm:block xl:max-w-[220px]">
              {settings.teacherName}
            </span>
          </div>
        </Link>

        <nav
          aria-label="Điều hướng chính"
          className="hidden shrink-0 items-center gap-4 text-sm font-medium text-[#3A332C] lg:flex xl:gap-6"
        >
          <Link
            href="/#gioi-thieu"
            className="whitespace-nowrap py-1 underline-offset-8 transition-colors decoration-[#B8925A] hover:text-[#8F2D22] hover:underline"
          >
            Giới thiệu
          </Link>
          <Link
            href="/#lich-hoc"
            className="whitespace-nowrap py-1 underline-offset-8 transition-colors decoration-[#B8925A] hover:text-[#8F2D22] hover:underline"
          >
            Lịch học
          </Link>
          <Link
            href="/#tai-lieu-mien-phi"
            className="whitespace-nowrap py-1 underline-offset-8 transition-colors decoration-[#B8925A] hover:text-[#8F2D22] hover:underline"
          >
            <span className="xl:hidden">Tài liệu</span>
            <span className="hidden xl:inline">Tài liệu miễn phí</span>
          </Link>
          <Link
            href="/choi"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#B8925A]/60 bg-[#FAF5EA] px-3 py-1.5 text-xs font-bold text-[#8F2D22] transition-colors hover:bg-[#F1E6D2]"
          >
            <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
            <span>Chơi Game</span>
          </Link>
          <Link
            href="/#tu-van"
            className="whitespace-nowrap py-1 underline-offset-8 transition-colors decoration-[#B8925A] hover:text-[#8F2D22] hover:underline"
          >
            <span className="xl:hidden">Tư vấn</span>
            <span className="hidden xl:inline">Đăng ký tư vấn</span>
          </Link>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/#tai-lieu-mien-phi"
            className="hidden min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold text-[#3A332C] hover:bg-[#EFE6D7] md:inline-flex lg:hidden"
          >
            Tài liệu
          </Link>
          <Link
            href="/choi"
            title="Chơi Game"
            aria-label="Chơi Game"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#B8925A]/60 bg-[#FAF5EA] px-2.5 text-xs font-bold text-[#8F2D22] hover:bg-[#EFE6D7] lg:hidden"
          >
            <Gamepad2 className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Game</span>
          </Link>

          {user ? (
            <>
              <Link
                href="/lop-hoc"
                title="Lớp học"
                aria-label="Lớp học"
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#244F44] px-2.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1B3D34] sm:px-3.5 sm:text-sm"
              >
                <GraduationCap className="h-4 w-4 shrink-0" />
                <span className="hidden min-[400px]:inline">Lớp học</span>
              </Link>
              {user.role === "TEACHER" && (
                <Link
                  href="/quan-tri"
                  title="Quản trị"
                  aria-label="Quản trị"
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#8F2D22] px-2.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#732219] sm:px-3.5 sm:text-sm"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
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
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] px-2.5 py-2 text-xs font-semibold text-[#4A433C] transition-colors hover:bg-[#F1E9DA] sm:px-3 sm:text-sm"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span className="hidden xl:inline">Đăng xuất</span>
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/dang-nhap"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#8F2D22] px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#732219] sm:px-4 sm:text-sm"
            >
              <LogIn className="h-4 w-4 shrink-0" />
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
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#8F2D22]/25 bg-[#8F2D22]/10 px-2.5 py-0.5 text-xs font-semibold text-[#8F2D22]">
      <LayoutDashboard className="h-3.5 w-3.5" />
      Giáo viên
    </span>
  );
}
