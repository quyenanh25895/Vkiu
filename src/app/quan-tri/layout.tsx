import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { getSiteSettings } from "@/lib/site-settings";
import { Navbar } from "@/components/Navbar";
import { AdminToastProvider } from "@/components/AdminToastProvider";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Gamepad2,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Users,
} from "lucide-react";

const navItems = [
  { href: "/quan-tri", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/quan-tri/hoc-sinh", label: "Học sinh & Phân lớp", icon: Users },
  { href: "/quan-tri/chuyen-de", label: "Chuyên đề & Giáo án", icon: BookOpen },
  { href: "/quan-tri/de-thi", label: "Đề luyện tập & Câu hỏi", icon: ClipboardList },
  { href: "/quan-tri/game", label: "Đấu trường Game", icon: Gamepad2 },
  { href: "/quan-tri/thong-ke", label: "Bảng điểm & Thống kê", icon: BarChart3 },
  { href: "/quan-tri/tu-van", label: "Tư vấn & Thông báo", icon: MessageSquare },
  { href: "/quan-tri/cai-dat", label: "Cài đặt & Mật khẩu", icon: Settings },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [teacher, settings] = await Promise.all([
    requireTeacher(),
    getSiteSettings(),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-64">
          <div className="editorial-card overflow-hidden rounded-2xl lg:sticky lg:top-20">
            <div className="h-1 bg-gradient-to-r from-[#8F2D22] via-[#B8925A] to-[#244F44]" />
            <div className="p-4">
              <div className="border-b border-[#E5DCCB] pb-3.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#8F2D22]">
                  Bàn làm việc Giáo viên
                </p>
                <p className="font-display mt-1 text-xl font-bold leading-snug text-[#1C1917]">
                  {settings.teacherName || teacher.fullName}
                </p>
              </div>
              <nav
                aria-label="Menu quản trị"
                className="mt-3 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
              >
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#ECE3D3] bg-[#FAF6EE]/70 px-3 py-2 text-xs font-semibold text-[#3A332C] transition-colors hover:bg-[#F7F1E5] hover:text-[#8F2D22] lg:min-h-[44px] lg:border-0 lg:bg-transparent lg:px-3.5 lg:py-2.5 lg:text-sm lg:font-medium"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[#8F2D22]/80" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <AdminToastProvider>{children}</AdminToastProvider>
        </main>
      </div>
    </div>
  );
}
