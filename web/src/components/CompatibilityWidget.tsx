"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Download,
  Flame,
  HeartHandshake,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
  UserPlus,
} from "lucide-react";

interface PetMini {
  id: string;
  name: string;
  image: string | null;
}

interface CompatibilityResult {
  score: number;
  vibeLabel: string;
  sourceName: string;
  sourceHandle: string;
  sourceStreak: number;
  sourcePet: PetMini;
  targetName: string;
  targetHandle: string;
  targetStreak: number;
  targetPet: PetMini;
  sharedPets: PetMini[];
  sharedPetsCount: number;
  sameActivePet: boolean;
  recommendedPet: {
    id: string;
    name: string;
    price_inr: number;
    image: string | null;
  } | null;
}

export default function CompatibilityWidget({
  defaultTargetHandle = "",
  sourceHandleDefault = "",
  showSourceInput = false,
}: {
  defaultTargetHandle?: string;
  sourceHandleDefault?: string;
  showSourceInput?: boolean;
}) {
  const [targetHandle, setTargetHandle] = useState(defaultTargetHandle);
  const [sourceHandle, setSourceHandle] = useState(sourceHandleDefault);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompatibilityResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [followedTarget, setFollowedTarget] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  async function handleFollowFromCard() {
    if (!result) return;
    setFollowBusy(true);
    try {
      const res = await fetch("/api/social/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetHandle: result.targetHandle,
          action: followedTarget ? "unfollow" : "follow",
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setFollowedTarget(Boolean(json.isFollowing));
        window.dispatchEvent(new Event("foxpet-social-updated"));
      }
    } finally {
      setFollowBusy(false);
    }
  }

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    const t = targetHandle.trim().replace(/^@+/, "");
    if (!t) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const qs = new URLSearchParams({ target: t });
      if (showSourceInput && sourceHandle.trim()) {
        qs.set("source", sourceHandle.trim().replace(/^@+/, ""));
      }
      const res = await fetch(`/api/profile/compatibility?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Could not check compatibility.");
      } else {
        setResult(json as CompatibilityResult);
      }
    } catch {
      setError("Network error while checking compatibility.");
    } finally {
      setLoading(false);
    }
  }

  function handleDownloadStoryCard() {
    if (!result) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, "#090d1a");
    grad.addColorStop(0.5, "#171f3b");
    grad.addColorStop(1, "#2b1633");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = "rgba(249, 115, 22, 0.22)";
    ctx.beginPath();
    ctx.arc(540, 820, 320, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fdba74";
    ctx.font = "bold 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FOXPET AI · WEEKLY COMPATIBILITY", 540, 260);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 66px sans-serif";
    ctx.fillText(
      `@${result.sourceHandle}  ×  @${result.targetHandle}`,
      540,
      420
    );

    ctx.fillStyle = "#f97316";
    ctx.font = "bold 240px sans-serif";
    ctx.fillText(`${result.score}%`, 540, 880);

    ctx.fillStyle = "#f9a8d4";
    ctx.font = "bold 52px sans-serif";
    ctx.fillText(result.vibeLabel, 540, 1060);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "38px sans-serif";
    ctx.fillText(
      `${result.sourcePet.name} × ${result.targetPet.name} · ${result.sharedPetsCount} Shared Pets`,
      540,
      1180
    );

    ctx.fillStyle = "#94a3b8";
    ctx.font = "34px sans-serif";
    ctx.fillText("Try yours at foxdesk-ai.vercel.app", 540, 1740);

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `foxpet-compatibility-${result.targetHandle}.png`;
    a.click();
  }

  async function handleCopyMatch() {
    if (!result || !navigator.clipboard) return;
    await navigator.clipboard.writeText(
      `@${result.sourceHandle} × @${result.targetHandle} scored ${result.score}% (${result.vibeLabel}) on FoxPet AI! Try yours at https://foxdesk-ai.vercel.app/u/${result.targetHandle}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-pink-500/15 border border-pink-400/30 text-pink-300 flex items-center justify-center">
            <HeartHandshake className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-white">
              Weekly Compatibility Challenge
            </h2>
            <p className="text-xs text-slate-400">
              Enter any friend&apos;s @username to see your live match card!
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleCheck} className="flex flex-wrap gap-2.5">
        {showSourceInput && (
          <input
            type="text"
            value={sourceHandle}
            onChange={(e) => setSourceHandle(e.target.value)}
            placeholder="Your @username"
            required
            className="flex-1 min-w-[160px] px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-pink-400"
          />
        )}
        {!defaultTargetHandle && (
          <input
            type="text"
            value={targetHandle}
            onChange={(e) => setTargetHandle(e.target.value)}
            placeholder="Enter friend's @username"
            required
            className="flex-1 min-w-[180px] px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-pink-400"
          />
        )}
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-orange-500 text-white text-xs font-bold hover:brightness-110 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loading
            ? "Checking..."
            : defaultTargetHandle
            ? `Check Compatibility with @${defaultTargetHandle}`
            : "Check Compatibility"}
        </button>
      </form>

      {error && (
        <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Rich On-Screen Professional Compatibility Card */}
      {result && (
        <div className="rounded-3xl bg-gradient-to-br from-[#161e38] via-[#12172d] to-[#26142e] border border-pink-400/35 p-6 shadow-2xl space-y-6">
          {/* Card Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-orange-300">
              FoxPet AI · Compatibility Card
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={followBusy}
                onClick={() => void handleFollowFromCard()}
                className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  followedTarget
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                    : "bg-orange-500 border-orange-400 text-slate-950 font-bold"
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                {followedTarget ? "Following ✓" : "Add Friend"}
              </button>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("foxpet-open-chat", {
                      detail: {
                        handle: result.targetHandle,
                        name: result.targetName,
                      },
                    })
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Chat
              </button>
              <button
                type="button"
                onClick={() => void handleCopyMatch()}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 text-sky-300" />
                )}
                {copied ? "Copied ✓" : "Share Text"}
              </button>
              <button
                type="button"
                onClick={handleDownloadStoryCard}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-pink-300" />
                Download Card
              </button>
            </div>
          </div>

          {/* Centerpiece: User Pet  vs  Score %  vs  Friend Pet */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center text-center">
            {/* Left User + Pet */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex flex-col items-center">
              <div className="w-24 h-24 rounded-2xl bg-[#090d1a]/70 flex items-center justify-center mb-2">
                {result.sourcePet.image ? (
                  <img
                    src={result.sourcePet.image}
                    alt={result.sourcePet.name}
                    className="w-20 h-20 object-contain drop-shadow-lg"
                  />
                ) : (
                  <Sparkles className="w-8 h-8 text-orange-400" />
                )}
              </div>
              <div className="text-sm font-bold text-white">
                {result.sourceName}
              </div>
              <div className="text-xs font-mono text-orange-300">
                @{result.sourceHandle}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {result.sourcePet.name}
              </div>
            </div>

            {/* Score Ring */}
            <div className="flex flex-col items-center justify-center">
              <div className="w-36 h-36 rounded-full bg-gradient-to-tr from-orange-500/25 via-pink-500/25 to-indigo-500/25 border-4 border-orange-400/60 flex flex-col items-center justify-center shadow-[0_0_40px_rgba(249,115,22,0.25)]">
                <div className="text-4xl font-extrabold text-white">
                  {result.score}%
                </div>
                <div className="text-[10px] uppercase tracking-wider text-pink-200 font-semibold mt-0.5">
                  Match
                </div>
              </div>
              <div className="text-sm font-bold text-pink-300 mt-3">
                {result.vibeLabel}
              </div>
            </div>

            {/* Right Friend + Pet */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex flex-col items-center">
              <div className="w-24 h-24 rounded-2xl bg-[#090d1a]/70 flex items-center justify-center mb-2">
                {result.targetPet.image ? (
                  <img
                    src={result.targetPet.image}
                    alt={result.targetPet.name}
                    className="w-20 h-20 object-contain drop-shadow-lg"
                  />
                ) : (
                  <Sparkles className="w-8 h-8 text-pink-400" />
                )}
              </div>
              <div className="text-sm font-bold text-white">
                {result.targetName}
              </div>
              <div className="text-xs font-mono text-pink-300">
                @{result.targetHandle}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {result.targetPet.name}
              </div>
            </div>
          </div>

          {/* Shared Pets Thumbnails + Streak Power */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div className="rounded-2xl bg-[#090d1a]/60 border border-white/10 p-4">
              <div className="text-xs font-semibold text-slate-300 mb-2.5">
                Shared Companions ({result.sharedPetsCount})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {result.sharedPets.map((sp) => (
                  <div
                    key={sp.id}
                    title={sp.name}
                    className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center p-1"
                  >
                    {sp.image ? (
                      <img
                        src={sp.image}
                        alt={sp.name}
                        className="w-9 h-9 object-contain"
                      />
                    ) : (
                      <Sparkles className="w-4 h-4 text-orange-300" />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#090d1a]/60 border border-white/10 p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold inline-flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-orange-400" />
                  Combined Focus Streak
                </span>
                <span className="font-bold text-orange-300">
                  {result.sourceStreak + result.targetStreak} days 🔥
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                {result.sameActivePet
                  ? `Both of you run ${result.sourcePet.name} on desktop!`
                  : `Duo Synergy: ${result.sourcePet.name} + ${result.targetPet.name}`}
              </div>
            </div>
          </div>

          {/* Recommended New Pet / Buy CTA inside the Card */}
          <div className="rounded-2xl bg-gradient-to-r from-orange-500/15 to-amber-500/10 border border-orange-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {result.recommendedPet?.image && (
                <img
                  src={result.recommendedPet.image}
                  alt={result.recommendedPet.name}
                  className="w-12 h-12 object-contain shrink-0"
                />
              )}
              <div>
                <div className="text-xs font-bold text-white">
                  {result.recommendedPet
                    ? `Boost Your Match with ${result.recommendedPet.name}!`
                    : "Unlock More Companions Together!"}
                </div>
                <div className="text-[11px] text-slate-300">
                  {result.recommendedPet
                    ? `Unlock ${result.recommendedPet.name} for ₹${result.recommendedPet.price_inr} to level up your collection.`
                    : "Browse Normal, Rare & Super Rare pets in the Store."}
                </div>
              </div>
            </div>

            <Link
              href="/#store"
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 hover:brightness-110 transition"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {result.recommendedPet
                ? `Buy New Pet · ₹${result.recommendedPet.price_inr}`
                : "Buy New Pet →"}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
