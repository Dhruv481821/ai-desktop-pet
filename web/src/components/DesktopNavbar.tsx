"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import NavbarAuth from "@/components/NavbarAuth";
import NavbarMessages from "@/components/NavbarMessages";
import NavbarNotifications from "@/components/NavbarNotifications";
import NavbarSearch from "@/components/NavbarSearch";

export default function DesktopNavbar({
  initialEmail = null,
  initialAvatarUrl = null,
  activeRoute,
}: {
  initialEmail?: string | null;
  initialAvatarUrl?: string | null;
  activeRoute?: "home" | "focus" | "rooms" | "feed";
}) {
  return (
    <header className="hidden md:block sticky top-0 z-30 border-b border-white/10 bg-[#090d1a]/85 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <img
            src="/assets/app_icon.png"
            alt="FoxPet AI"
            className="w-8 h-8 rounded-lg"
          />
          <span className="font-bold tracking-tight text-white">
            FoxPet <span className="text-orange-400">AI</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium text-slate-300">
          <Link
            href="/#store"
            className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
          >
            Pet Store
          </Link>
          <Link
            href="/focus"
            className={`px-3 py-1.5 rounded-full transition ${
              activeRoute === "focus"
                ? "bg-orange-500 text-slate-950 font-bold"
                : "hover:bg-white/10 hover:text-white"
            }`}
          >
            Focus
          </Link>
          <Link
            href="/rooms"
            className={`px-3 py-1.5 rounded-full transition ${
              activeRoute === "rooms"
                ? "bg-orange-500 text-slate-950 font-bold"
                : "hover:bg-white/10 hover:text-white"
            }`}
          >
            Rooms
          </Link>
          <Link
            href="/feed"
            className={`px-3 py-1.5 rounded-full transition ${
              activeRoute === "feed"
                ? "bg-orange-500 text-slate-950 font-bold"
                : "hover:bg-white/10 hover:text-white"
            }`}
          >
            Feed
          </Link>
          <Link
            href="/#feedback"
            className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
          >
            Feedback
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href="/feed?compose=1"
            className="px-3 py-1.5 rounded-full bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/40 text-orange-300 text-xs font-bold inline-flex items-center gap-1 transition shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Post
          </Link>
          <NavbarSearch />
          <NavbarNotifications initialSignedIn={Boolean(initialEmail)} />
          <NavbarMessages initialSignedIn={Boolean(initialEmail)} />
          <NavbarAuth
            initialEmail={initialEmail}
            initialAvatarUrl={initialAvatarUrl}
          />
        </div>
      </div>
    </header>
  );
}
