import Link from "next/link";
import { requireTeacher } from "@/lib/auth-guard";
import { Navbar } from "@/components/Navbar";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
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
  { href: "/quan-tri/thong-ke", label: "Bảng điểm & Thống kê", icon: BarChart3 },
  { href: "/quan-tri/tu-van", label: "Tư vấn & Thông báo", icon: MessageSquare },
  { href: "/quan-tri/cai-dat", label: "Cài đặt & Mật khẩu", icon: Settings },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const teacher = await requireTeacher();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-64">
          <div className="rounded-2xl border border-[#E8E1D5] bg-white p-4 shadow-xs lg:sticky lg:top-20">
            <div className="border-b border-[#EFE8DD] pb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9B3B2E]">
                Khu vực Giáo viên
              </p>
              <p className="font-literary mt-1 text-base font-bold text-[#1F2421]">
                {teacher.fullName}
              </p>
            </div>
            <nav aria-label="Menu quản trị" className="mt-3 flex flex-wrap gap-1.5 lg:flex-col">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#3A332C] hover:bg-[#F3ECE1] hover:text-[#9B3B2E] transition-colors"
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
