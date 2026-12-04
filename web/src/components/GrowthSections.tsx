"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Flame,
  Gift,
  Glasses,
  Headphones,
  Crown,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import type { PetCatalogItem } from "@/lib/pets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface LeaderboardEntry {
  name: string;
  handle: string;
  streak: number;
  activePet: string;
}

export const PET_ACCESSORIES = [
  { id: "none", label: "None", emoji: "✨", vipOnly: false },
  { id: "beanie", label: "Cozy Beanie", emoji: "🧢", vipOnly: false },
  { id: "glasses", label: "Focus Glasses", emoji: "🕶️", vipOnly: false },
  { id: "headphones", label: "Lo-Fi Headphones", emoji: "🎧", vipOnly: false },
  { id: "crown", label: "Golden Crown", emoji: "👑", vipOnly: true },
] as const;

export default function GrowthSections({
  username,
  initialStreak,
  initialLastCheckin,
  initialReferralCount,
  initialReferralClaimed,
  initialReferredBy,
  initialAccessory,
  vipActive,
  normalPets,
  onPetUnlocked,
  onAccessoryChanged,
}: {
  username: string;
  initialStreak: number;
  initialLastCheckin: string;
  initialReferralCount: number;
  initialReferralClaimed: boolean;
  initialReferredBy: string;
  initialAccessory: string;
  vipActive: boolean;
  normalPets: PetCatalogItem[];
  onPetUnlocked: (petId: string) => void;
  onAccessoryChanged: (acc: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [streak, setStreak] = useState(initialStreak);
  const [lastCheckin, setLastCheckin] = useState(initialLastCheckin);
  const [streakBusy, setStreakBusy] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const [referralCount] = useState(initialReferralCount);
  const [referralClaimed, setReferralClaimed] = useState(initialReferralClaimed);
  const [referredBy, setReferredBy] = useState(initialReferredBy);
  const [friendCode, setFriendCode] = useState("");
  const [selectedRewardPet, setSelectedRewardPet] = useState(
    normalPets[0]?.id ?? "panda"
  );
  const [refNotice, setRefNotice] = useState<string | null>(null);
  const [refBusy, setRefBusy] = useState(false);
  const [refCopied, setRefCopied] = useState(false);

  const [accessory, setAccessory] = useState(initialAccessory || "none");
  const [accBusy, setAccBusy] = useState(false);

  useEffect(() => {
    fetch("/api/profile/streak")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && Array.isArray(j.leaderboard)) {
          setLeaderboard(j.leaderboard);
        }
      })
      .catch(() => null);
  }, [streak]);

  async function handleCheckin() {
    setStreakBusy(true);
    try {
      const res = await fetch("/api/profile/streak", { method: "POST" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setStreak(json.streak);
        setLastCheckin(json.lastCheckin);
      }
    } finally {
      setStreakBusy(false);
    }
  }

  async function handleCopyInvite() {
    const url = `${window.location.origin}/auth?ref=${encodeURIComponent(username)}`;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      setRefCopied(true);
      setTimeout(() => setRefCopied(false), 2500);
    }
  }

  async function handleApplyReferral(e: React.FormEvent) {
    e.preventDefault();
    if (!friendCode.trim()) return;
    setRefBusy(true);
    setRefNotice(null);
    try {
      const res = await fetch("/api/profile/referral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apply", referrerHandle: friendCode }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setReferredBy(json.referredBy);
        setFriendCode("");
        setRefNotice(`Referred by @${json.referredBy} applied ✓`);
      } else {
        setRefNotice(json.error || "Could not apply referral.");
      }
    } finally {
      setRefBusy(false);
    }
  }

  async function handleClaimReward() {
    setRefBusy(true);
    setRefNotice(null);
    try {
      const res = await fetch("/api/profile/referral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim", petId: selectedRewardPet }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setReferralClaimed(true);
        onPetUnlocked(json.unlockedPetId);
        setRefNotice(`Unlocked ${json.unlockedPetName} for FREE! 🎉`);
      } else {
        setRefNotice(json.error || "Could not claim reward.");
      }
    } finally {
      setRefBusy(false);
    }
  }

  async function handleEquipAccessory(accId: string, vipOnly: boolean) {
    if (vipOnly && !vipActive) {
      setRefNotice("Golden Crown is unlocked with VIP All-Access Pass!");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setAccBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { pet_accessory: accId },
      });
      if (!error) {
        setAccessory(accId);
        onAccessoryChanged(accId);
      }
    } finally {
      setAccBusy(false);
    }
  }

  const checkedInToday = lastCheckin === today;

  return (
    <div className="space-y-6">
      {/* 1. Daily Focus Streak & Top Focusers Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-400/35 text-orange-300 text-xs font-bold">
                <Flame className="w-3.5 h-3.5" />
                {streak}-Day Focus Streak 🔥
              </div>
              <h3 className="text-base font-bold text-white mt-2.5">
                Daily Accountability Check-In
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Check in once every day to grow your streak and climb the
                FoxPet AI Top Focusers board.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={checkedInToday || streakBusy}
            onClick={() => void handleCheckin()}
            className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
              checkedInToday
                ? "bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 cursor-default"
                : "bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 hover:brightness-110"
            }`}
          >
            {checkedInToday
              ? "Checked In Today ✓"
              : streakBusy
              ? "Checking In..."
              : "Check In Today (+1 Day 🔥)"}
          </button>
        </div>

        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Trophy className="w-4 h-4 text-amber-400" />
            Top Focusers Leaderboard
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-400">
              Check in today to claim #1 on the leaderboard!
            </p>
          ) : (
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {leaderboard.map((row, idx) => (
                <div
                  key={`${row.handle}-${idx}`}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/5 text-xs"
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
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. Referral Reward System: Invite 3 Friends -> 1 Normal Pet FREE */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-indigo-500/10 border border-emerald-400/25 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <Gift className="w-4 h-4" />
              Referral Reward · {Math.min(3, referralCount)}/3 Friends Invited
            </div>
            <h3 className="text-lg font-bold text-white mt-1">
              Invite 3 Friends → Unlock 1 Normal Pet FREE
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Share your `@handle` or invite link. When 3 friends enter your
              handle, pick any Normal pet free!
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {refCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-orange-400" />
            )}
            {refCopied ? "Invite Link Copied ✓" : "Copy Invite Link"}
          </button>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all"
            style={{ width: `${Math.min(100, (referralCount / 3) * 100)}%` }}
          />
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {!referredBy ? (
            <form
              onSubmit={handleApplyReferral}
              className="flex flex-wrap items-center gap-2"
            >
              <Users className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={friendCode}
                onChange={(e) => setFriendCode(e.target.value)}
                placeholder="Invited by? Enter friend's @username"
                className="px-3 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white min-w-[220px]"
              />
              <button
                type="submit"
                disabled={refBusy}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Apply
              </button>
            </form>
          ) : (
            <span className="text-xs text-slate-300">
              Invited by <strong className="text-white">@{referredBy}</strong>{" "}
              ✓
            </span>
          )}

          {referralCount >= 3 && !referralClaimed && normalPets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedRewardPet}
                onChange={(e) => setSelectedRewardPet(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white"
              >
                {normalPets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={refBusy}
                onClick={() => void handleClaimReward()}
                className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Unlock Free Pet 🎁
              </button>
            </div>
          )}
          {referralClaimed && (
            <span className="text-xs text-emerald-300 font-semibold">
              Referral Free Pet Unlocked ✓
            </span>
          )}
        </div>

        {refNotice && (
          <div className="text-xs text-amber-200 font-medium">{refNotice}</div>
        )}
      </div>

      {/* 3. Custom Pet Accessories */}
      <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-400" />
              Pet Accessories
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Style your active companion with hats, glasses, or headphones.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-slate-400">
            <Glasses className="w-4 h-4" />
            <Headphones className="w-4 h-4" />
            <Crown className="w-4 h-4 text-amber-400" />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {PET_ACCESSORIES.map((acc) => {
            const active = accessory === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                disabled={accBusy}
                onClick={() => void handleEquipAccessory(acc.id, acc.vipOnly)}
                className={`p-3 rounded-2xl border text-center transition cursor-pointer ${
                  active
                    ? "bg-orange-500/20 border-orange-400 text-white"
                    : "bg-[#0d1326] border-white/10 text-slate-300 hover:border-white/25"
                }`}
              >
                <div className="text-2xl">{acc.emoji}</div>
                <div className="text-xs font-semibold mt-1">{acc.label}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {acc.vipOnly ? (vipActive ? "VIP ✓" : "VIP") : "Free"}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
