"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  FileText,
  Gamepad2,
  Menu,
  MessageSquare,
  X,
} from "lucide-react";

const MOBILE_LINKS = [
  { href: "/#gioi-thieu", label: "Giới thiệu lớp học", icon: BookOpen },
  { href: "/#lich-hoc", label: "Lịch học", icon: CalendarDays },
  { href: "/#tai-lieu-mien-phi", label: "Tài liệu miễn phí", icon: FileText },
  { href: "/choi", label: "Đấu trường Game (PIN)", icon: Gamepad2, highlight: true },
  { href: "/#tu-van", label: "Đăng ký tư vấn", icon: MessageSquare },
];

export function MobileNavMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative lg:hidden">
      <button
        ref={toggleBtnRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
        title={open ? "Đóng menu" : "Menu"}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D3C5AE] bg-[#FFFDF9] text-[#3A332C] transition-colors hover:bg-[#F1E9DA]"
      >
        {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>

      {open && (
        <nav
          aria-label="Menu điều hướng di động"
          className="absolute right-0 top-12 z-50 w-60 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[#D8CCB8] bg-[#FFFDF9] p-1.5 shadow-xl"
        >
          {MOBILE_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                  item.highlight
                    ? "bg-[#FAF5EA] text-[#8F2D22] hover:bg-[#F1E6D2]"
                    : "text-[#3A332C] hover:bg-[#F7F1E5] hover:text-[#8F2D22]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-[#8F2D22]" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
