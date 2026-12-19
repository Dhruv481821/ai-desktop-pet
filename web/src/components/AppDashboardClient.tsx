"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Coins,
  Download,
  Flame,
  MessageCircle,
  Play,
  Plus,
  Sparkles,
  Store,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import MobileAppNav from "@/components/MobileAppNav";
import NavbarMessages from "@/components/NavbarMessages";
import NavbarNotifications from "@/components/NavbarNotifications";
import type { UserEconomy } from "@/lib/economyStore";
import type { PetCatalogItem } from "@/lib/pets";

interface LeaderboardEntry {
  name: string;
  handle: string;
  streak: number;
  activePet: string;
}

export default function AppDashboardClient({
  isSignedIn,
  displayName,
  handle,
  avatarUrl,
  initialActivePetId,
  unlockedPets,
  initialEconomy,
  initialStreak,
}: {
  isSignedIn: boolean;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  initialActivePetId: string;
  unlockedPets: PetCatalogItem[];
  initialEconomy: UserEconomy;
  initialStreak: number;
}) {
  const [activePetId, setActivePetId] = useState(initialActivePetId);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [apkUpdate, setApkUpdate] = useState<{
    version: string;
    downloadUrl: string;
    notes: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/profile/streak")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.leaderboard)) setLeaderboard(d.leaderboard);
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramVer = params.get("apk");
    if (paramVer) {
      localStorage.setItem("foxpet_apk_ver", paramVer);
    }
    const installedVer = paramVer || localStorage.getItem("foxpet_apk_ver") || "";
    const isAndroidApk =
      Boolean((window as unknown as { Capacitor?: unknown }).Capacitor) ||
      /; wv\)/i.test(navigator.userAgent) ||
      Boolean(installedVer);
    if (!isAndroidApk) return;

    fetch("/api/app-version", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { version?: string; downloadUrl?: string; notes?: string } | null) => {
        if (!data?.version || !data.downloadUrl) return;
        const current = installedVer || "1.0";
        if (current !== data.version) {
          setApkUpdate({
            version: data.version,
            downloadUrl: data.downloadUrl,
            notes: data.notes || "Performance & security update available.",
          });
        }
      })
      .catch(() => null);
  }, []);

  const activePet =
    unlockedPets.find((p) => p.id === activePetId) ?? unlockedPets[0];

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const handleQuickSwitch = async (petId: string) => {
    if (!isSignedIn || petId === activePetId || switchingId) return;
    setSwitchingId(petId);
    try {
      const res = await fetch("/api/profile/active-pet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ petId }),
      });
      if (res.ok) {
        setActivePetId(petId);
      }
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.14),_transparent_55%)]">
      {/* App Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 bg-[#0a0f1e]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/profile"
            className="w-9 h-9 rounded-full overflow-hidden bg-white/5 border border-white/15 flex items-center justify-center shrink-0"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-4 h-4 text-slate-300" />
            )}
          </Link>
          <div className="min-w-0">
            <p className="text-xs text-slate-400 leading-none">{greeting},</p>
            <p className="text-sm font-bold text-white truncate mt-0.5">
              {displayName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/feed?compose=1"
            className="px-2.5 py-1.5 rounded-full bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/40 text-orange-300 text-xs font-bold inline-flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Post
          </Link>
          <NavbarNotifications initialSignedIn={isSignedIn} />
          <NavbarMessages initialSignedIn={isSignedIn} />
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-5">
        {apkUpdate && (
          <div className="rounded-2xl bg-gradient-to-r from-indigo-500/20 via-orange-500/15 to-amber-500/15 border border-orange-400/40 p-4 flex items-center justify-between gap-3 shadow-lg">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-orange-300">
                App Update Available (v{apkUpdate.version})
              </p>
              <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                {apkUpdate.notes}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={apkUpdate.downloadUrl}
                className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                Update
              </a>
              <button
                type="button"
                aria-label="Dismiss update"
                onClick={() => setApkUpdate(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {!isSignedIn && (
          <div className="rounded-2xl bg-orange-500/15 border border-orange-400/35 p-4 flex items-center justify-between gap-3">
            <div className="text-xs text-orange-100">
              Sign in to save your Focus Streak, FoxCoins &amp; 3D Companions.
            </div>
            <Link
              href="/auth"
              className="px-4 py-2 rounded-xl bg-orange-500 text-slate-950 font-bold text-xs shrink-0"
            >
              Sign In
            </Link>
          </div>
        )}

        {/* Active Companion & Focus Launcher Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300">
              Lv. {initialEconomy.level} · {initialEconomy.mood}
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold">
                <Coins className="w-3.5 h-3.5" />
                {initialEconomy.coins}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-400/30 text-orange-300 text-xs font-bold">
                <Flame className="w-3.5 h-3.5" />
                {initialStreak}d
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-2xl bg-[#090d1a] border border-white/10 flex items-center justify-center p-2 shrink-0">
              <img
                src={activePet?.preview_image_url || "/assets/fox.png"}
                alt={activePet?.name || "Companion"}
                className="w-20 h-20 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.65)]"
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-400">Active Companion</p>
              <h1 className="text-lg font-extrabold text-white truncate">
                {activePet?.name || "Bandana Fox"}
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                @{handle} · {initialEconomy.totalFocusMinutes} mins focused
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/focus"
                  prefetch={true}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Focus Timer
                </Link>
                <Link
                  href="/store"
                  prefetch={true}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Store className="w-3.5 h-3.5 text-orange-400" />
                  Pet Store
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Quick 1-Tap Pet Switcher */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Quick Switch Pet ({unlockedPets.length})
            </h2>
            <Link
              href="/store"
              prefetch={true}
              className="text-xs font-semibold text-orange-300"
            >
              Browse All →
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {unlockedPets.map((pet) => {
              const isSelected = pet.id === activePetId;
              return (
                <button
                  key={pet.id}
                  type="button"
                  disabled={switchingId === pet.id}
                  onClick={() => void handleQuickSwitch(pet.id)}
                  className={`w-24 shrink-0 rounded-2xl p-2.5 border text-center transition cursor-pointer ${
                    isSelected
                      ? "bg-orange-500/15 border-orange-400/60"
                      : "bg-[#11172a] border-white/10 hover:border-white/25"
                  }`}
                >
                  <img
                    src={pet.preview_image_url || "/assets/fox.png"}
                    alt={pet.name}
                    className="w-12 h-12 object-contain mx-auto"
                  />
                  <p className="text-[11px] font-semibold text-white truncate mt-1.5">
                    {pet.name}
                  </p>
                  {isSelected && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-orange-300 font-bold">
                      <Check className="w-2.5 h-2.5" /> Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick App Actions */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/rooms"
            className="rounded-2xl bg-[#11172a] border border-white/10 hover:border-indigo-400/40 p-4 flex items-center gap-3 transition"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Focus Rooms</p>
              <p className="text-[11px] text-slate-400">Study with friends</p>
            </div>
          </Link>

          <Link
            href="/feed"
            className="rounded-2xl bg-[#11172a] border border-white/10 hover:border-orange-400/40 p-4 flex items-center gap-3 transition"
          >
            <div className="w-10 h-10 rounded-xl bg-orange-500/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Mini-Moments</p>
              <p className="text-[11px] text-slate-400">Community feed</p>
            </div>
          </Link>

          <Link
            href="/messages"
            className="rounded-2xl bg-[#11172a] border border-white/10 hover:border-sky-400/40 p-4 flex items-center gap-3 transition"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Messages</p>
              <p className="text-[11px] text-slate-400">Real-time chat</p>
            </div>
          </Link>

          <Link
            href="/profile"
            className="rounded-2xl bg-[#11172a] border border-white/10 hover:border-emerald-400/40 p-4 flex items-center gap-3 transition"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">My Profile</p>
              <p className="text-[11px] text-slate-400">Stats &amp; invites</p>
            </div>
          </Link>
        </div>

        {/* Top Focusers Leaderboard (Moved here from /profile) */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Trophy className="w-4 h-4 text-amber-400" />
            Top Focusers Leaderboard
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-400">
              Complete a focus session to climb the leaderboard!
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {leaderboard.map((row, idx) => (
                <Link
                  key={`${row.handle}-${idx}`}
                  href={`/u/@${encodeURIComponent(row.handle)}`}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/5 text-xs transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-bold text-amber-300 w-5">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold text-white truncate">
                      {row.name}
                    </span>
                    <span className="text-slate-400 font-mono text-[11px] truncate">
                      @{row.handle}
                    </span>
                  </div>
                  <span className="font-bold text-orange-300 shrink-0">
                    {row.streak}d 🔥
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>

      <MobileAppNav />
    </div>
  );
}
