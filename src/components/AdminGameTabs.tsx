import Link from "next/link";
import { Disc3, Gamepad2, Layers } from "lucide-react";

interface AdminGameTabsProps {
  activeTab: "rooms" | "decks" | "wheel";
  roomCount?: number;
  deckCount?: number;
}

export function AdminGameTabs({
  activeTab,
  roomCount,
  deckCount,
}: AdminGameTabsProps) {
  const tabs = [
    {
      key: "rooms" as const,
      href: "/quan-tri/game",
      label: "Phòng Đấu trường PIN",
      badge: typeof roomCount === "number" ? roomCount : undefined,
      icon: Gamepad2,
    },
    {
      key: "decks" as const,
      href: "/quan-tri/game?tab=decks",
      label: "Kho Bộ Thẻ & Điền Thơ",
      badge: typeof deckCount === "number" ? deckCount : undefined,
      icon: Layers,
    },
    {
      key: "wheel" as const,
      href: "/quan-tri/game/vong-quay",
      label: "Vòng quay gọi tên",
      badge: undefined,
      icon: Disc3,
    },
  ];

  return (
    <nav
      aria-label="Chuyển mục Đấu trường Game"
      className="flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-[#E5DCCB] bg-[#FAF6EE] p-1.5 sm:flex-wrap sm:gap-2"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.key;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:min-h-[42px] sm:gap-2 sm:px-4 sm:text-sm ${
              isActive
                ? "bg-[#8F2D22] text-white shadow-xs"
                : "text-[#3A332C] hover:bg-[#EFE6D7] hover:text-[#8F2D22]"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{tab.label}</span>
            {typeof tab.badge === "number" && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-[#E5DCCB]/80 text-[#3A332C]"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
