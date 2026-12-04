"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Settings, Timer, Users } from "lucide-react";

const NAV_ITEMS = [
  { href: "/app", label: "Home", icon: Home },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/search", label: "Search", icon: Search },
  { href: "/rooms", label: "Rooms", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export default function MobileAppNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile App Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#0a0f1e]/95 backdrop-blur-lg border-t border-white/10 flex items-center justify-around px-2 pb-safe"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href ||
          (item.href !== "/app" && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={true}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition ${
              active
                ? "text-orange-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Icon className={`w-5 h-5 ${active ? "scale-110" : ""} transition-transform`} />
            <span className="text-[10px] font-semibold">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
