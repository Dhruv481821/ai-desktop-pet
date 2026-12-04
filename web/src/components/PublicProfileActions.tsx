"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Check,
  Loader2,
  MessageCircle,
  UserCheck,
  UserPlus,
} from "lucide-react";

type PublicProfileActionsProps = {
  targetHandle: string;
  initialIsFollowing: boolean;
  initialIsFollower: boolean;
  initialIsBlocked?: boolean;
  isOwnProfile: boolean;
  isSignedIn: boolean;
};

export default function PublicProfileActions({
  targetHandle,
  initialIsFollowing,
  initialIsFollower,
  initialIsBlocked = false,
  isOwnProfile,
  isSignedIn,
}: PublicProfileActionsProps) {
  const router = useRouter();
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [isBlocked, setIsBlocked] = useState(initialIsBlocked);
  const [busy, setBusy] = useState(false);

  if (isOwnProfile) {
    return (
      <div className="flex items-center gap-2">
        <a
          href="/profile"
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition"
        >
          Edit My Profile
        </a>
        <a
          href="/messages"
          className="px-4 py-2 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/35 text-xs font-semibold text-orange-300 inline-flex items-center gap-1.5 transition"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Messages
        </a>
      </div>
    );
  }

  const isMutual = isFollowing && initialIsFollower;

  const handleFollowToggle = async () => {
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(`/u/@${targetHandle}`)}`);
      return;
    }
    const nextState = !isFollowing;
    setIsFollowing(nextState);
    setBusy(true);
    try {
      const res = await fetch("/api/social/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetHandle,
          action: nextState ? "follow" : "unfollow",
        }),
      });
      if (!res.ok) {
        setIsFollowing(!nextState);
      }
    } catch {
      setIsFollowing(!nextState);
    } finally {
      setBusy(false);
    }
  };

  const handleMessageClick = () => {
    const dest = `/messages?with=${encodeURIComponent(targetHandle)}`;
    if (!isSignedIn) {
      router.push(`/auth?next=${encodeURIComponent(dest)}`);
      return;
    }
    router.push(dest);
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={handleFollowToggle}
        disabled={busy}
        className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 ${
          isMutual
            ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/40"
            : isFollowing
              ? "bg-white/10 hover:bg-white/15 text-slate-200 border border-white/20"
              : "bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-slate-950 font-bold"
        }`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : isMutual ? (
          <UserCheck className="w-3.5 h-3.5" />
        ) : isFollowing ? (
          <Check className="w-3.5 h-3.5" />
        ) : (
          <UserPlus className="w-3.5 h-3.5" />
        )}
        {isMutual
          ? "Friends ✓"
          : isFollowing
            ? "Following"
            : initialIsFollower
              ? "Follow Back"
              : "Follow"}
      </button>

      <button
        type="button"
        onClick={handleMessageClick}
        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
      >
        <MessageCircle className="w-3.5 h-3.5 text-orange-400" />
        Message
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!isSignedIn) {
            router.push(`/auth?next=${encodeURIComponent(`/u/@${targetHandle}`)}`);
            return;
          }
          const nextBlocked = !isBlocked;
          setIsBlocked(nextBlocked);
          if (nextBlocked) setIsFollowing(false);
          setBusy(true);
          try {
            const res = await fetch("/api/social/block", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                targetHandle,
                action: nextBlocked ? "block" : "unblock",
              }),
            });
            if (!res.ok) setIsBlocked(!nextBlocked);
          } finally {
            setBusy(false);
          }
        }}
        className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
          isBlocked
            ? "bg-rose-500/20 border-rose-400/40 text-rose-300"
            : "bg-white/5 hover:bg-rose-500/15 border-white/10 text-slate-300 hover:text-rose-300"
        }`}
      >
        <Ban className="w-3.5 h-3.5" />
        {isBlocked ? "Blocked" : "Block"}
      </button>
    </div>
  );
}
